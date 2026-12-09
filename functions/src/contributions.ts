import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
export const reviewTargetContribution=onCall({region:'asia-southeast1'},async r=>{
 if(!r.auth)throw new HttpsError('unauthenticated','Login required');
 const uid=r.auth.uid,d=r.data||{},db=getFirestore();
 if(typeof d.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(d.id)||!['approve','reject'].includes(d.action))throw new HttpsError('invalid-argument','Thao tác không hợp lệ');
 const ref=db.collection('targetContributions').doc(d.id);
 return db.runTransaction(async t=>{
  const u=await t.get(db.doc(`users/${uid}`)),p=await t.get(ref);
  if(u.get('status')!=='active'||!u.get('globalPermissions')?.includes('targets.create'))throw new HttpsError('permission-denied','Không có quyền duyệt');
  if(!p.exists||p.get('status')!=='pending')throw new HttpsError('failed-precondition','Đề xuất đã được xử lý hoặc không tồn tại');
  const note=typeof d.note==='string'?d.note.trim():'';
  if(note.length>1000|| (d.action==='reject'&&!note))throw new HttpsError('invalid-argument','Nhập lý do từ chối (tối đa 1000 ký tự)');
  const stamp={reviewedBy:uid,reviewedAt:FieldValue.serverTimestamp(),note};
  if(d.action==='approve'){
   if(typeof d.fieldId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(d.fieldId)||!Number.isInteger(d.level)||d.level<1||d.level>99||typeof d.content!=='string'||!d.content.trim()||d.content.length>4000||typeof d.strategy!=='string'||d.strategy.length>8000)throw new HttpsError('invalid-argument','Mục tiêu không hợp lệ');
   const f=await t.get(db.doc(`fields/${d.fieldId}`));if(f.get('status')!=='active')throw new HttpsError('failed-precondition','Lĩnh vực không hoạt động');
   const payload={fieldId:d.fieldId,level:d.level,content:d.content.trim(),strategy:d.strategy.trim()};
   t.create(db.collection('targets').doc(ref.id),{...payload,status:'active',createdBy:uid,updatedBy:uid,createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});
   t.update(ref,{status:'approved',targetId:ref.id,approvedContent:payload,...stamp});
  }else t.update(ref,{status:'rejected',...stamp});
  t.create(db.collection('auditLogs').doc(),{action:`contributions.${d.action}`,entityId:ref.id,actorId:uid,createdAt:FieldValue.serverTimestamp()});return {ok:true};
 });
});
