import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
const levels=['independent','gesture_verbal','physical','verbal_prompt'];
const outcomes=['unassessed','achieved','progress','support'];
function id(v:unknown):string{if(typeof v!=='string'||!/^[\w-]{1,128}$/.test(v))throw new HttpsError('invalid-argument','ID không hợp lệ');return v;}
function str(v:unknown,max:number):string{if(typeof v!=='string'||v.length>max)throw new HttpsError('invalid-argument','Nội dung không hợp lệ');return v.trim();}
export const mutateReport=onCall({region:'asia-southeast1'},async r=>{
 if(!r.auth)throw new HttpsError('unauthenticated','Cần đăng nhập');
 const uid=r.auth.uid,d=r.data||{},childId=id(d.childId),db=getFirestore(),action=String(d.action);
 const perm=({create:'reports.create',save:'reports.update',submit:'reports.submit',withdraw:'reports.withdraw',approve:'reports.approve',requestRevision:'reports.requestRevision',reopen:'reports.update',publish:'reports.publish',unpublish:'reports.publish'} as Record<string,string>)[action];
 if(!perm||!['create','save','submit','withdraw','approve','requestRevision','reopen','publish','unpublish'].includes(action))throw new HttpsError('invalid-argument','Thao tác không hợp lệ');
 return db.runTransaction(async t=>{
 const child=await t.get(db.doc(`children/${childId}`)),u=await t.get(db.doc(`users/${uid}`)),g=await t.get(db.doc(`users/${uid}/childGrants/${childId}`));
 if(!child.exists)throw new HttpsError('not-found','Không tìm thấy trẻ');
 const c=await t.get(db.doc(`users/${uid}/centerGrants/${id(child.get('centerId'))}`));
 if(u.get('status')!=='active'||!(u.get('globalPermissions')?.includes(perm)||g.get('status')==='active'&&g.get('permissions')?.includes(perm)||c.get('permissions')?.includes(perm)))throw new HttpsError('permission-denied','Không có quyền');
 const stamp={updatedBy:uid,updatedAt:FieldValue.serverTimestamp()};
 if(action==='create'){
 const plan=await t.get(db.doc(`plans/${id(d.planId)}`));if(!plan.exists||plan.get('childId')!==childId||!(plan.get('latestApprovedVersion')||plan.get('status')==='approved'))throw new HttpsError('failed-precondition','Cần kế hoạch đã duyệt');
 const version=plan.get('latestApprovedVersion')??plan.get('version'),vref=plan.ref.collection('versions').doc(String(version)),v=await t.get(vref),items=(await t.get(vref.collection('items'))).docs;
 if(!v.exists||!items.length||items.length!==v.get('itemCount')||items.length>200)throw new HttpsError('failed-precondition','Phiên bản kế hoạch không hợp lệ');
 const ref=db.collection('reports').doc(`${childId}_${plan.get('month')}`),old=await t.get(ref);if(old.exists)throw new HttpsError('already-exists','Báo cáo tháng đã tồn tại');
 t.create(ref,{childId,centerId:child.get('centerId'),month:plan.get('month'),planId:plan.id,planVersion:version,status:'draft',version:1,revision:1,itemCount:items.length,summary:'',createdBy:uid,createdByName:u.get('displayName')||uid,createdAt:FieldValue.serverTimestamp(),...stamp});
 for(const item of items)t.create(ref.collection('items').doc(item.id),{...item.data(),sourcePlanItemId:item.id,note:''});
 t.create(db.collection('auditLogs').doc(),{action:'reports.create',entityId:ref.id,childId,actorId:uid,createdAt:FieldValue.serverTimestamp()});return {reportId:ref.id};
 }
 const ref=db.collection('reports').doc(id(d.reportId)),old=await t.get(ref);if(!old.exists||old.get('childId')!==childId)throw new HttpsError('not-found','Không tìm thấy báo cáo');
 if(old.get('revision')!==d.revision)throw new HttpsError('aborted','Báo cáo đã thay đổi, hãy mở lại');

 if(['requestRevision','reopen','publish','unpublish','approve'].includes(action)){
 const state=old.get('status'), version=Number(old.get('version')), latest=old.get('latestApprovedVersion')??(state==='approved'?version:null);
 const patch:Record<string,unknown>={revision:Number(old.get('revision'))+1,updatedBy:uid,updatedAt:FieldValue.serverTimestamp()};
 const note=str(d.note??'',4000);
 if(action==='requestRevision'){if(state!=='pending'||!note)throw new HttpsError('failed-precondition','Cần tài liệu chờ duyệt và nhận xét');patch.status='revision_required';patch.reviewNote=note;}
 if(action==='reopen'){if(state!=='approved')throw new HttpsError('failed-precondition','Cần tài liệu đã duyệt');patch.status='draft';patch.version=version+1;patch.latestApprovedVersion=latest;}
 if(action==='publish'||action==='unpublish'){if(action==='publish'){if(!latest)throw new HttpsError('failed-precondition','Chưa có bản duyệt');const v=await t.get(ref.collection('versions').doc(String(latest)));if(!v.exists)throw new HttpsError('failed-precondition','Thiếu phiên bản');patch.publishedMeta={version:latest,approvedAt:v.get('approvedAt')??null};}else{patch.publishedMeta=null;}patch.publishedVersion=action==='publish'?latest:null;patch.publishedAt=action==='publish'?FieldValue.serverTimestamp():null;patch.publishedBy=action==='publish'?uid:null;}
 if(action==='approve'){if(state!=='pending')throw new HttpsError('failed-precondition','Cần báo cáo chờ duyệt');const rows=(await t.get(ref.collection('items'))).docs;if(!rows.length||rows.some(i=>!String(i.get('note')??'').trim()))throw new HttpsError('failed-precondition','Báo cáo chưa hoàn thiện');const v=ref.collection('versions').doc(String(version));t.create(v,{version,summary:old.get('summary')??'',planId:old.get('planId'),planVersion:old.get('planVersion'),itemCount:rows.length,approvedBy:uid,approvedAt:FieldValue.serverTimestamp()});for(const row of rows)t.create(v.collection('items').doc(row.id),row.data());Object.assign(patch,{status:'approved',latestApprovedVersion:version,approvedBy:uid,approvedAt:FieldValue.serverTimestamp(),reviewNote:note});}
 if(action==='publish'||action==='unpublish')t.set(db.doc(`parentPublicationSignals/${childId}`),{changedAt:FieldValue.serverTimestamp()});
 t.update(ref,patch);t.create(ref.collection('reviews').doc(),{action,version,actorId:uid,note,createdAt:FieldValue.serverTimestamp()});t.create(db.collection('auditLogs').doc(),{action:`reports.${action}`,entityId:ref.id,childId,actorId:uid,createdAt:FieldValue.serverTimestamp()});return {reportId:ref.id};
 }
 if(action==='withdraw'?old.get('status')!=='pending':!['draft','revision_required'].includes(old.get('status')))throw new HttpsError('failed-precondition','Trạng thái không cho phép');
 const items=(await t.get(ref.collection('items'))).docs;
 let patch:Record<string,unknown>={...stamp,revision:old.get('revision')+1};
 if(action==='save'){
 if(!Array.isArray(d.items)||d.items.length!==items.length||items.length>200)throw new HttpsError('invalid-argument','Danh sách không hợp lệ');const seen=new Set<string>();
 for(const x of d.items){const k=id(x.id),prior=items.find(i=>i.id===k);if(!prior||seen.has(k))throw new HttpsError('invalid-argument','Đánh giá không hợp lệ');seen.add(k);t.update(prior.ref,{note:str(x.note,4000)});}
 patch.summary=str(d.summary??'',8000);
 }else if(action==='submit'){if(!items.length||items.some(i=>!String(i.get('note')??'').trim()))throw new HttpsError('failed-precondition','Cần tổng kết tất cả mục tiêu');patch={...patch,status:'pending',submittedBy:uid,submittedAt:FieldValue.serverTimestamp()};}else patch.status='draft';
 t.update(ref,patch);t.create(db.collection('auditLogs').doc(),{action:`reports.${action}`,entityId:ref.id,childId,actorId:uid,createdAt:FieldValue.serverTimestamp()});return {reportId:ref.id};
 });
});
