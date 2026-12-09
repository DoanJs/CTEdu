import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {defineSecret} from 'firebase-functions/params';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {S3Client,PutObjectCommand,HeadObjectCommand,GetObjectCommand,DeleteObjectCommand,CopyObjectCommand} from '@aws-sdk/client-s3';
import {getSignedUrl} from '@aws-sdk/s3-request-presigner';
import {v2 as cloudinary} from 'cloudinary';
import {activeUser,requirePermission} from './security/access';
import {GoogleAuth} from 'google-auth-library';
const converter=defineSecret('GOTENBERG_URL');
const config=defineSecret('MEDIA_CONFIG');
const types:Record<string,string>={'image/jpeg':'image','image/png':'image','image/webp':'image','video/mp4':'video','video/webm':'video','application/pdf':'document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'document','application/vnd.openxmlformats-officedocument.presentationml.presentation':'document','text/plain':'document','application/zip':'document','application/vnd.openxmlformats-officedocument.wordprocessingml.document':'document'};
export const manageMedia=onCall({region:'asia-southeast1',secrets:[config,converter],timeoutSeconds:120,memory:'512MiB'},async r=>{
 if(!r.auth)throw new HttpsError('unauthenticated','Cần đăng nhập');
 const uid=r.auth.uid,u=await activeUser(uid),d=r.data??{},childId=d.childId;
 if(typeof childId!=='string'||!childId||childId.includes('/'))throw new HttpsError('invalid-argument','Trẻ không hợp lệ');
 const parentOnly=u.roleIds?.includes('parent')&&!u.roleIds?.includes('teacher')&&!u.globalPermissions?.includes('children.update');
 if(parentOnly){if(d.action!=='view')throw new HttpsError('permission-denied','Chỉ được xem');await requirePermission(uid,'children.read',childId);const member=await getFirestore().doc(`childMemberships/${childId}:${uid}`).get();if(member.get('status')!=='active'||member.get('relationship')!=='parent')throw new HttpsError('permission-denied','Không có liên kết');}else await requirePermission(uid,'plans.update',childId);
 const db=getFirestore(),child=await db.doc(`children/${childId}`).get();if(!child.exists)throw new HttpsError('not-found','Không tìm thấy trẻ');
 const admin=u.globalPermissions?.includes('children.update')===true;
 const c=JSON.parse(config.value());
 const s3=new S3Client({region:'auto',endpoint:`https://${c.r2AccountId}.r2.cloudflarestorage.com`,credentials:{accessKeyId:c.r2AccessKeyId,secretAccessKey:c.r2SecretAccessKey},requestChecksumCalculation:'WHEN_REQUIRED',responseChecksumValidation:'WHEN_REQUIRED'});
 cloudinary.config({cloud_name:c.cloudName,api_key:c.cloudApiKey,api_secret:c.cloudApiSecret,secure:true});
 const col=db.collection('children').doc(childId).collection('media');
 const title=(v:unknown)=>typeof v==='string'?v.trim().slice(0,200):'';
 const note=(v:unknown)=>typeof v==='string'?v.trim().slice(0,2000):'';
 const audit=(action:string,id:string)=>({action:`media.${action}`,childId,entityId:id,actorId:uid,actorName:u.fullName||u.displayName||uid,createdAt:FieldValue.serverTimestamp()});
 if(d.action==='begin'){
  const kind=types[d.mime],size=d.size;if(!kind||!Number.isSafeInteger(size)||size<1||size>(kind==='image'?10:kind==='video'?100:20)*1024*1024||!title(d.title))throw new HttpsError('invalid-argument','Loại file hoặc dung lượng không hợp lệ');
  const ref=col.doc(),key=`CTEdu/media/${childId}/${ref.id}`,provider=kind==='image'?'cloudinary':'r2';
  let upload:object;
  if(provider==='cloudinary'){const params={timestamp:Math.floor(Date.now()/1000),public_id:key,...(c.cloudFolderMode==='fixed'?{}:{asset_folder:`CTEdu/media/${childId}`}),type:'authenticated',overwrite:false};upload={url:`https://api.cloudinary.com/v1_1/${c.cloudName}/image/upload`,fields:{...params,api_key:c.cloudApiKey,signature:cloudinary.utils.api_sign_request(params,c.cloudApiSecret)}};}
  else upload={url:await getSignedUrl(s3,new PutObjectCommand({Bucket:c.r2Bucket,Key:`${key}/pending`,ContentType:d.mime,ContentLength:size}),{expiresIn:600})};
  await ref.create({childId,key,provider,kind,mime:d.mime,size,title:title(d.title),note:note(d.note),ownerId:uid,ownerName:u.fullName||u.displayName||uid,status:'uploading',visibility:'internal',createdAt:FieldValue.serverTimestamp()});
  return {id:ref.id,provider,...upload};
 }
 if(typeof d.id!=='string'||!d.id||d.id.includes('/'))throw new HttpsError('invalid-argument','File không hợp lệ');
 const ref=col.doc(d.id),snap=await ref.get(),m=snap.data();if(!m)throw new HttpsError('not-found','Không tìm thấy file');
 if(d.action!=='view'&&!admin&&m.ownerId!==uid)throw new HttpsError('permission-denied','Không có quyền chỉnh sửa');
 const cloud=m.provider==='cloudinary',object={Bucket:c.r2Bucket,Key:m.key};
 if(d.action==='finish'){
  if(m.status==='ready')return {ok:true};if(m.status!=='uploading')throw new HttpsError('failed-precondition','File không còn chờ tải');
  let size:number,format:string|null=null,etag:string|undefined;
  if(cloud){const x=await cloudinary.api.resource(m.key,{resource_type:'image',type:'authenticated'});size=x.bytes;format=x.format;if(!['jpg','jpeg','png','webp'].includes(format??''))throw new HttpsError('failed-precondition','Ảnh không hợp lệ');}
  else{const x=await s3.send(new HeadObjectCommand({...object,Key:`${m.key}/pending`}));size=x.ContentLength??0;etag=x.ETag;if(x.ContentType!==m.mime)throw new HttpsError('failed-precondition','Loại file không khớp');}
  if(size!==m.size)throw new HttpsError('failed-precondition','Dung lượng không khớp');
  if(!cloud){if(!etag)throw new HttpsError('failed-precondition','Thiếu ETag');await s3.send(new CopyObjectCommand({...object,CopySource:`${c.r2Bucket}/${m.key}/pending`,CopySourceIfMatch:etag}));}
  await db.runTransaction(async t=>{const current=await t.get(ref);if(current.get('status')!=='uploading')throw new HttpsError('aborted','Trạng thái đã thay đổi');t.update(ref,{status:'ready',format,updatedAt:FieldValue.serverTimestamp()});t.create(db.collection('auditLogs').doc(),audit('upload',ref.id));});if(!cloud)await s3.send(new DeleteObjectCommand({...object,Key:`${m.key}/pending`})).catch(()=>undefined);return {ok:true};
 }
 if(d.action==='view'){
  if(parentOnly&&m.visibility!=='shared')throw new HttpsError('permission-denied','Tư liệu chưa chia sẻ');
  if(m.status!=='ready')throw new HttpsError('failed-precondition','File chưa sẵn sàng');
  if(d.preview&&!d.download&&m.kind==='document'&&m.mime.startsWith('application/vnd.openxmlformats-officedocument.')){
   const preview={Bucket:c.r2Bucket,Key:`${m.key}/preview.pdf`};
   let exists=false;try{await s3.send(new HeadObjectCommand(preview));exists=true;}catch(e){if((e as {$metadata?:{httpStatusCode?:number}}).$metadata?.httpStatusCode!==404)throw e;}
   if(!exists){const original=await s3.send(new GetObjectCommand(object));if(!original.Body)throw new HttpsError('not-found','Thiếu file gốc');const bytes=await original.Body.transformToByteArray();const ext=m.mime.includes('spreadsheet')?'xlsx':m.mime.includes('presentation')?'pptx':'docx';const form=new FormData();form.append('files',new Blob([new Uint8Array(bytes)],{type:m.mime}),`document.${ext}`);const url=converter.value().trim().replace(/\/+$/,'');if(!url.startsWith('https://'))throw new HttpsError('failed-precondition','Gotenberg HTTPS required');const audience=new URL(url).origin;const client=await new GoogleAuth().getIdTokenClient(audience);const token=await client.idTokenProvider.fetchIdToken(audience);const response=await fetch(`${url}/forms/libreoffice/convert`,{method:'POST',headers:{Authorization:`Bearer ${token}`},body:form,signal:AbortSignal.timeout(90000),redirect:'error'});if(!response.ok)throw new HttpsError('unavailable',`Không thể tạo preview (${response.status})`);const pdf=Buffer.from(await response.arrayBuffer());if(pdf.subarray(0,5).toString()!=='%PDF-')throw new HttpsError('internal','PDF không hợp lệ');await s3.send(new PutObjectCommand({...preview,Body:pdf,ContentType:'application/pdf'}));}
   const latest=await ref.get();if(latest.get('status')!=='ready'||(parentOnly&&latest.get('visibility')!=='shared'))throw new HttpsError('permission-denied','Quyền xem đã thay đổi');return {url:await getSignedUrl(s3,new GetObjectCommand({...preview,ResponseContentType:'application/pdf',ResponseContentDisposition:'inline'}),{expiresIn:300}),mime:'application/pdf'};
  }
  const url=cloud?cloudinary.utils.private_download_url(m.key,m.format,{resource_type:'image',type:'authenticated',expires_at:Math.floor(Date.now()/1000)+300,attachment:!!d.download}):await getSignedUrl(s3,new GetObjectCommand({...object,ResponseContentDisposition:d.download?'attachment': 'inline',ResponseContentType:m.mime}),{expiresIn:300});return {url,mime:m.mime};
 }
 if(d.action==='edit'){
  if(!title(d.title))throw new HttpsError('invalid-argument','Cần nhập tiêu đề');await db.runTransaction(async t=>{const current=await t.get(ref);if(current.get('status')!=='ready')throw new HttpsError('failed-precondition','File chưa sẵn sàng');t.update(ref,{title:title(d.title),note:note(d.note),...(admin&&['internal','shared'].includes(d.visibility)?{visibility:d.visibility}:{}),updatedAt:FieldValue.serverTimestamp()});t.create(db.collection('auditLogs').doc(),audit('edit',ref.id));});return {ok:true};
 }
 if(d.action==='delete'){
  await ref.update({status:'deleting',updatedAt:FieldValue.serverTimestamp()});
  if(cloud)await cloudinary.uploader.destroy(m.key,{resource_type:'image',type:'authenticated',invalidate:true});else {await s3.send(new DeleteObjectCommand(object));await s3.send(new DeleteObjectCommand({...object,Key:`${m.key}/preview.pdf`}));await s3.send(new DeleteObjectCommand({...object,Key:`${m.key}/pending`}));}
  const b=db.batch();b.update(ref,{status:'deleted',updatedAt:FieldValue.serverTimestamp()});b.create(db.collection('auditLogs').doc(),audit('delete',ref.id));await b.commit();return {ok:true};
 }
 throw new HttpsError('invalid-argument','Thao tác không hợp lệ');
});
