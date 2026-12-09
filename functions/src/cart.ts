import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
const region='asia-southeast1';
function id(v:unknown):string {if(typeof v!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(v))throw new HttpsError('invalid-argument','ID không hợp lệ');return v;}
function ids(v:unknown):string[]{if(!Array.isArray(v)||!v.length||v.length>50)throw new HttpsError('invalid-argument','Chọn từ 1 đến 50 mục tiêu');return [...new Set(v.map(id))];}
function str(v:unknown,max:number){if(typeof v!=='string'||v.length>max)throw new HttpsError('invalid-argument','Nội dung không hợp lệ');return v.trim();}
export const mutateCart=onCall({region},async r=>{
 if(!r.auth)throw new HttpsError('unauthenticated','Login required');
 const uid=r.auth.uid,d=r.data||{},childId=id(d.childId),db=getFirestore(),items=db.collection(`carts/${childId}/items`);
 return db.runTransaction(async t=>{
  const u=await t.get(db.doc(`users/${uid}`)),child=await t.get(db.doc(`children/${childId}`)),grant=await t.get(db.doc(`users/${uid}/childGrants/${childId}`));
  if(!child.exists)throw new HttpsError('not-found','Không tìm thấy trẻ');
  const center=await t.get(db.doc(`users/${uid}/centerGrants/${id(child.get('centerId'))}`));
  if(u.get('status')!=='active'||!(u.get('globalPermissions')?.includes('carts.write')|| (grant.get('status')==='active'&&grant.get('permissions')?.includes('carts.write'))||center.get('permissions')?.includes('carts.write')))throw new HttpsError('permission-denied','Không có quyền sửa giỏ');
  const stamp={updatedBy:uid,updatedAt:FieldValue.serverTimestamp()};let changed=0;
  if(d.action==='add'){
   const selected=ids(d.targetIds),targets=await t.getAll(...selected.map(x=>db.doc(`targets/${x}`))),existing=await t.getAll(...selected.map(x=>items.doc(x)));
   const fields=await Promise.all(targets.map(s=>{if(!s.exists||s.get('status')!=='active')throw new HttpsError('failed-precondition','Mục tiêu không còn hoạt động');return t.get(db.doc(`fields/${id(s.get('fieldId'))}`));}));
   for(let i=0;i<targets.length;i++){const s=targets[i],f=fields[i];if(f.get('status')!=='active')throw new HttpsError('failed-precondition','Lĩnh vực không còn hoạt động');if(existing[i].exists)continue;t.create(items.doc(s.id),{targetId:s.id,fieldId:f.id,fieldName:f.get('name'),level:s.get('level'),content:s.get('content'),strategy:s.get('strategy'),revision:1,createdBy:uid,createdAt:FieldValue.serverTimestamp(),...stamp});changed++;}
  }else if(d.action==='save'){
   const ref=d.itemId?items.doc(id(d.itemId)):items.doc(),old=await t.get(ref),f=await t.get(db.doc(`fields/${id(d.fieldId)}`));const content=str(d.content,4000),strategy=str(d.strategy,8000),level=d.level;
   if(!content||!Number.isInteger(level)||level<1||level>99||!f.exists||(!old.exists&&f.get('status')!=='active')||(old.exists&&f.get('status')!=='active'&&old.get('fieldId')!==f.id))throw new HttpsError('invalid-argument','Mục tiêu không hợp lệ');
   if(d.itemId&&(!old.exists||old.get('revision')!==d.revision))throw new HttpsError('aborted','Mục tiêu đã thay đổi, hãy mở lại');
   if(d.contribution && (old.exists || !['propose','direct'].includes(d.contribution)))throw new HttpsError('invalid-argument','Chỉ đóng góp khi tạo mục tiêu riêng');
   if(d.contribution){
    const direct=d.contribution==='direct';
    if(direct&&!u.get('globalPermissions')?.includes('targets.create'))throw new HttpsError('permission-denied','Không có quyền thêm trực tiếp');
    const proposal=db.collection('targetContributions').doc();
    const target=db.collection('targets').doc(proposal.id);
    const payload={fieldId:f.id,level,content,strategy};
    t.create(proposal,{...payload,authorId:uid,status:direct?'approved':'pending',createdAt:FieldValue.serverTimestamp(),...(direct?{targetId:target.id,reviewedBy:uid,reviewedAt:FieldValue.serverTimestamp()}: {})});
    if(direct)t.create(target,{...payload,status:'active',createdBy:uid,createdAt:FieldValue.serverTimestamp(),...stamp});
    t.create(db.collection('auditLogs').doc(),{action:direct?'contributions.direct':'contributions.submit',entityId:proposal.id,actorId:uid,createdAt:FieldValue.serverTimestamp()});
   }
   t.set(ref,{fieldId:f.id,fieldName:f.get('name'),content,strategy,level,revision:old.exists?old.get('revision')+1:1,...stamp,...(!old.exists?{targetId:null,createdBy:uid,createdAt:FieldValue.serverTimestamp()}:{})},{merge:true});changed=1;
  }else if(d.action==='delete'){
   const selected=ids(d.itemIds),old=await t.getAll(...selected.map(x=>items.doc(x)));for(const s of old){if(s.exists){t.delete(s.ref);changed++;}}
  }else throw new HttpsError('invalid-argument','Thao tác không hợp lệ');
  if(changed)t.create(db.collection('auditLogs').doc(),{action:`carts.${d.action}`,childId,actorId:uid,count:changed,createdAt:FieldValue.serverTimestamp()});return {changed};
 });
});
