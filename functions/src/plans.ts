import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
function id(v:unknown):string{if(typeof v!=='string'||!/^[\w-]{1,128}$/.test(v))throw new HttpsError('invalid-argument','ID không hợp lệ');return v;}
function str(v:unknown,max:number):string{if(typeof v!=='string'||v.length>max)throw new HttpsError('invalid-argument','Nội dung không hợp lệ');return v.trim();}
const supportLevels=['independent','gesture_verbal','physical','verbal_prompt'];
function support(v:unknown):string|null{if(v===null||v===undefined||v==='')return null;if(typeof v!=='string'||!supportLevels.includes(v))throw new HttpsError('invalid-argument','Mức độ hỗ trợ không hợp lệ');return v;}
export const mutatePlan=onCall({region:'asia-southeast1'},async r=>{
 if(!r.auth)throw new HttpsError('unauthenticated','Cần đăng nhập');
 const uid=r.auth.uid,d=r.data||{},childId=id(d.childId),db=getFirestore();
 const action=String(d.action),perm=({create:'plans.create',save:'plans.update',append:'plans.update',submit:'plans.submit',withdraw:'plans.withdraw',requestRevision:'plans.requestRevision',reopen:'plans.update',publish:'plans.publish',unpublish:'plans.publish',approve:'plans.approve'} as Record<string,string>)[action];
 if(!['create','save','append','submit','withdraw','approve','requestRevision','reopen','publish','unpublish'].includes(action)||!perm)throw new HttpsError('invalid-argument','Thao tác không hợp lệ');
 return db.runTransaction(async t=>{
 const child=await t.get(db.doc(`children/${childId}`)),u=await t.get(db.doc(`users/${uid}`)),g=await t.get(db.doc(`users/${uid}/childGrants/${childId}`));
 if(!child.exists)throw new HttpsError('not-found','Không tìm thấy trẻ');
 const c=await t.get(db.doc(`users/${uid}/centerGrants/${id(child.get('centerId'))}`));
 if(u.get('status')!=='active'||!(u.get('globalPermissions')?.includes(perm)||g.get('status')==='active'&&g.get('permissions')?.includes(perm)||c.get('permissions')?.includes(perm)))throw new HttpsError('permission-denied','Không có quyền');
 const month=action==='create'?str(d.month,7):'';
 if(action==='create'&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw new HttpsError('invalid-argument','Tháng không hợp lệ');
 const ref=db.collection('plans').doc(action==='create'?`${childId}_${month}`:id(d.planId)),old=await t.get(ref);
 if(action==='create'?old.exists:!old.exists||old.get('childId')!==childId)throw new HttpsError('failed-precondition','Kế hoạch đã tồn tại hoặc không hợp lệ');
 if(action!=='create'&&old.get('revision')!==d.revision)throw new HttpsError('aborted','Kế hoạch đã thay đổi, hãy mở lại');

 if(['requestRevision','reopen','publish','unpublish'].includes(action)){
 const state=old.get('status'), version=Number(old.get('version')), latest=old.get('latestApprovedVersion')??(state==='approved'?version:null);
 const patch:Record<string,unknown>={revision:Number(old.get('revision'))+1,updatedBy:uid,updatedAt:FieldValue.serverTimestamp()};
 const note=str(d.note??'',4000);
 if(action==='requestRevision'){if(state!=='pending'||!note)throw new HttpsError('failed-precondition','Cần tài liệu chờ duyệt và nhận xét');patch.status='revision_required';patch.reviewNote=note;}
 if(action==='reopen'){if(state!=='approved')throw new HttpsError('failed-precondition','Cần tài liệu đã duyệt');patch.status='draft';patch.version=version+1;patch.latestApprovedVersion=latest;}
 if(action==='publish'||action==='unpublish'){if(action==='publish'){if(!latest)throw new HttpsError('failed-precondition','Chưa có bản duyệt');const v=await t.get(ref.collection('versions').doc(String(latest)));if(!v.exists)throw new HttpsError('failed-precondition','Thiếu phiên bản');patch.publishedMeta={version:latest,approvedAt:v.get('approvedAt')??null};}else{patch.publishedMeta=null;}patch.publishedVersion=action==='publish'?latest:null;patch.publishedAt=action==='publish'?FieldValue.serverTimestamp():null;patch.publishedBy=action==='publish'?uid:null;}
 
 if(action==='publish'||action==='unpublish')t.set(db.doc(`parentPublicationSignals/${childId}`),{changedAt:FieldValue.serverTimestamp()});
 t.update(ref,patch);t.create(ref.collection('reviews').doc(),{action,version,actorId:uid,note,createdAt:FieldValue.serverTimestamp()});t.create(db.collection('auditLogs').doc(),{action:`plans.${action}`,entityId:ref.id,childId,actorId:uid,createdAt:FieldValue.serverTimestamp()});return {planId:ref.id};
 }
 const status=old.exists?old.get('status'):undefined;
 if(action!=='create'&&(['withdraw','approve'].includes(action)?status!=='pending':!['draft','revision_required'].includes(status)))throw new HttpsError('failed-precondition','Trạng thái không cho phép thao tác');
 const items=ref.collection('items'),existing=action==='create'?[]:(await t.get(items)).docs;
 const stamp={updatedBy:uid,updatedAt:FieldValue.serverTimestamp()};
 let count=existing.length;
 if(action==='create'||action==='append'){
 if(!Array.isArray(d.itemIds)||!d.itemIds.length||d.itemIds.length>50)throw new HttpsError('invalid-argument','Chọn 1–50 mục tiêu');
 const ids=[...new Set<string>(d.itemIds.map(id))],sources=await t.getAll(...ids.map(x=>db.doc(`carts/${childId}/items/${x}`)));
 if(sources.some(s=>!s.exists))throw new HttpsError('failed-precondition','Mục tiêu không còn trong giỏ');
 const fresh=sources.filter(s=>!existing.some(e=>e.id===s.id));if(count+fresh.length>200)throw new HttpsError('invalid-argument','Tối đa 200 mục tiêu');
 for(const s of fresh){const v=s.data()!;t.create(items.doc(s.id),{sourceCartItemId:s.id,targetId:v.targetId??null,fieldId:v.fieldId,fieldName:v.fieldName,level:v.level,content:v.content,strategy:v.strategy,supportLevel:null,order:count++});}
 }else if(action==='save'){
 if(!Array.isArray(d.items)||d.items.length>200)throw new HttpsError('invalid-argument','Danh sách không hợp lệ');
 if(d.items.length!==existing.length)throw new HttpsError('invalid-argument','Không được thay đổi danh sách mục tiêu khi chỉnh sửa');
 const seen=new Set<string>();for(const v of d.items){const k=id(v.id),prior=existing.find(s=>s.id===k);if(!prior||seen.has(k))throw new HttpsError('invalid-argument','Mục tiêu không hợp lệ');seen.add(k);t.update(prior.ref,{supportLevel:support(v.supportLevel)});}

 }else if(action==='submit'){if(!count)throw new HttpsError('failed-precondition','Kế hoạch chưa có mục tiêu');if(existing.some(s=>!supportLevels.includes(s.get('supportLevel'))))throw new HttpsError('failed-precondition','Vui lòng chọn mức độ hỗ trợ cho tất cả mục tiêu trước khi gửi duyệt');}
 if(action==='approve'){t.create(ref.collection('reviews').doc(),{action,version:old.get('version'),actorId:uid,note:str(d.note??'',4000),createdAt:FieldValue.serverTimestamp()});if(!count||existing.some(s=>!supportLevels.includes(s.get('supportLevel'))))throw new HttpsError('failed-precondition','Kế hoạch chưa hoàn thiện');const version=ref.collection('versions').doc(String(old.get('version')));t.create(version,{version:old.get('version'),approvedBy:uid,approvedAt:FieldValue.serverTimestamp(),itemCount:count});for(const item of existing)t.create(version.collection('items').doc(item.id),item.data());}
 const revision=action==='create'?1:Number(old.get('revision'))+1;
 if(action==='create')t.create(ref,{childId,month,centerId:child.get('centerId'),status:'draft',revision,version:1,itemCount:count,createdBy:uid,createdByName:u.get('displayName')||uid,createdAt:FieldValue.serverTimestamp(),...stamp});
 else t.update(ref,{revision,itemCount:count,...stamp,...(action==='submit'?{status:'pending',submittedAt:FieldValue.serverTimestamp(),submittedBy:uid}:action==='withdraw'?{status:'draft'}:action==='approve'?{status:'approved',latestApprovedVersion:old.get('version'),reviewNote:str(d.note??'',4000),approvedBy:uid,approvedAt:FieldValue.serverTimestamp()}:{})});
 t.create(db.collection('auditLogs').doc(),{action:`plans.${action}`,entityId:ref.id,childId,actorId:uid,createdAt:FieldValue.serverTimestamp()});return {planId:ref.id,revision};
 });
});
