import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {defineSecret} from 'firebase-functions/params';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {S3Client,PutObjectCommand,GetObjectCommand} from '@aws-sdk/client-s3';
import {getSignedUrl} from '@aws-sdk/s3-request-presigner';
import {createHash,randomUUID} from 'node:crypto';
const config=defineSecret('MEDIA_CONFIG');
export const manageStaffFaceReference=onCall({region:'asia-southeast1',secrets:[config]},async r=>{
 const uid=r.auth?.uid,d=r.data??{},db=getFirestore();
 if(!uid)throw new HttpsError('unauthenticated','Cần đăng nhập');
 const actor=await db.doc(`users/${uid}`).get();
 if(actor.get('status')!=='active'||!actor.get('globalPermissions')?.includes('users.manage'))throw new HttpsError('permission-denied','Không có quyền');
 if(typeof d.staffId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(d.staffId))throw new HttpsError('invalid-argument','Nhân sự không hợp lệ');
 const staff=await db.doc(`users/${d.staffId}`).get();
 if(!staff.exists||(!['history','view'].includes(d.action)&&(staff.get('status')!=='active'||!staff.get('roleIds')?.some((x:string)=>['admin','teacher'].includes(x)))))throw new HttpsError('failed-precondition','Nhân sự không hoạt động');
 const ref=db.doc(`staffFaceReferences/${d.staffId}`),root=await ref.get();
 if(d.action==='status')return {version:root.get('latestVersion')??0,status:root.get('status')??'missing'};
 if(d.action==='history'){const [versions,embeddings]=await Promise.all([ref.collection('versions').orderBy('version','desc').get(),ref.collection('embeddings').select('modelVersion').get()]);const validated=new Set(embeddings.docs.map(x=>x.id));return {latestVersion:root.get('latestVersion')??0,versions:versions.docs.map(x=>({version:x.get('version'),status:validated.has(x.id)?'validated':x.get('status'),createdAt:x.get('createdAt')?.toMillis()??null,createdBy:x.get('createdBy')??'',sizeBytes:x.get('sizeBytes')??0}))};}
 const c=JSON.parse(config.value()),s3=new S3Client({region:'auto',endpoint:`https://${c.r2AccountId}.r2.cloudflarestorage.com`,credentials:{accessKeyId:c.r2AccessKeyId,secretAccessKey:c.r2SecretAccessKey},requestChecksumCalculation:'WHEN_REQUIRED',responseChecksumValidation:'WHEN_REQUIRED'});
 if(d.action==='view'){
 const version=d.version??root.get('latestVersion');if(!Number.isInteger(version)||version<1)throw new HttpsError('invalid-argument','Phiên bản không hợp lệ');const v=await ref.collection('versions').doc(`v${version}`).get();if(!v.exists)throw new HttpsError('not-found','Chưa có ảnh');
 await db.collection('staffAttendanceConfigAudit').add({actorId:uid,action:'face.view',staffId:d.staffId,version:v.get('version'),createdAt:FieldValue.serverTimestamp()});
 return {url:await getSignedUrl(s3,new GetObjectCommand({Bucket:c.r2Bucket,Key:v.get('objectKey'),ResponseCacheControl:'private, no-store'}),{expiresIn:120})};
 }
 if(d.action!=='register'||typeof d.image!=='string'||d.image.length>1400000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d.image))throw new HttpsError('invalid-argument','Ảnh JPEG không hợp lệ');
 const bytes=Buffer.from(d.image.split(',')[1],'base64');if(bytes.length<4||bytes.length>1000000||bytes[0]!==255||bytes[1]!==216||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)throw new HttpsError('invalid-argument','Ảnh JPEG không hợp lệ');
 const previous=root.get('latestVersion')??0;if(d.expectedVersion!==previous)throw new HttpsError('aborted','Phiên bản đã thay đổi');
 const version=previous+1,key=`CTEdu/staff-attendance/references/${d.staffId}/v${version}-${randomUUID()}.jpg`,sha256=createHash('sha256').update(bytes).digest('hex');
 await s3.send(new PutObjectCommand({Bucket:c.r2Bucket,Key:key,Body:bytes,ContentType:'image/jpeg',CacheControl:'private, no-store'}));
 await db.runTransaction(async tx=>{const [current,a]=await Promise.all([tx.get(ref),tx.get(db.doc(`users/${uid}`))]);if(a.get('status')!=='active'||!a.get('globalPermissions')?.includes('users.manage'))throw new HttpsError('permission-denied','Quyền đã thay đổi');if((current.get('latestVersion')??0)!==previous)throw new HttpsError('aborted','Phiên bản đã thay đổi');tx.create(ref.collection('versions').doc(`v${version}`),{version,objectKey:key,sha256,sizeBytes:bytes.length,status:'pendingValidation',createdAt:FieldValue.serverTimestamp(),createdBy:uid});tx.set(ref,{latestVersion:version,status:'pendingValidation',updatedAt:FieldValue.serverTimestamp()});tx.create(db.collection('staffAttendanceConfigAudit').doc(),{actorId:uid,action:'face.register',staffId:d.staffId,version,createdAt:FieldValue.serverTimestamp()});});return {version,status:'pendingValidation'};
});
