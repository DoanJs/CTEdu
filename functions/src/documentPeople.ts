import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {getFirestore} from 'firebase-admin/firestore';
import {requirePermission} from './security/access';
import {personName} from './personName';
export const getDocumentPeople=onCall({region:'asia-southeast1'},async r=>{
 if(!r.auth)throw new HttpsError('unauthenticated','Cần đăng nhập');
 const {childId,kind,ids}=r.data??{};
 const valid=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=200&&!v.includes('/');
 if(!valid(childId)||(kind!=='plans'&&kind!=='reports')||!Array.isArray(ids)||ids.length>50||!ids.every(valid))throw new HttpsError('invalid-argument','Dữ liệu không hợp lệ');
 await requirePermission(r.auth.uid,kind==='plans'?'plans.read':'reports.read',childId);
 await requirePermission(r.auth.uid,kind==='plans'?'plans.update':'reports.update',childId);
 const db=getFirestore();const refs=Array.from(new Set<string>(ids)).map(id=>db.collection(kind).doc(id));
 const docs=refs.length?await db.getAll(...refs):[];
 const authors=new Set<string>();for(const d of docs){if(d.exists&&d.get('childId')===childId&&valid(d.get('createdBy')))authors.add(d.get('createdBy'));}
 const people=authors.size?await db.getAll(...Array.from(authors,id=>db.collection('users').doc(id))):[];
 return {people:people.filter(p=>p.exists).map(p=>({id:p.id,name:personName(p),avatarUrl:typeof p.get('avatarUrl')==='string'?p.get('avatarUrl'):null}))};
});

// Resolve only actors belonging to the authorized document's own history.
export const getDocumentHistoryPeople=onCall({region:'asia-southeast1'},async r=>{
 if(!r.auth)throw new HttpsError('unauthenticated','Cần đăng nhập');
 const {childId,kind,id,history}=r.data??{};
 const valid=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=200&&!v.includes('/');
 if(!valid(childId)||!valid(id)||(kind!=='plans'&&kind!=='reports')||(history!=='reviews'&&history!=='versions'))throw new HttpsError('invalid-argument','Dữ liệu không hợp lệ');
 await requirePermission(r.auth.uid,kind==='plans'?'plans.read':'reports.read',childId);
 await requirePermission(r.auth.uid,kind==='plans'?'plans.update':'reports.update',childId);
 const db=getFirestore(),ref=db.collection(kind).doc(id),doc=await ref.get();
 if(!doc.exists||doc.get('childId')!==childId)throw new HttpsError('permission-denied','Không có quyền truy cập tài liệu');
 const rows=await ref.collection(history).get();const ids=new Set<string>();
 for(const row of rows.docs){const actor=row.get(history==='reviews'?'actorId':'approvedBy');if(valid(actor))ids.add(actor);}
 const people=ids.size?await db.getAll(...Array.from(ids,uid=>db.collection('users').doc(uid))):[];
 return {people:people.filter(p=>p.exists).map(p=>({id:p.id,name:personName(p),avatarUrl:typeof p.get('avatarUrl')==='string'?p.get('avatarUrl'):null}))};
});
