import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {getFirestore,Timestamp,FieldPath} from 'firebase-admin/firestore';
import {activeUser,requirePermission} from './security/access';
export async function requirePublishedParent(uid:string,childId:string){
 const u=await activeUser(uid);if(!u.roleIds?.includes('parent'))throw new HttpsError('permission-denied','Không phải phụ huynh');
 const db=getFirestore();const [m,g]=await Promise.all([db.doc(`childMemberships/${childId}:${uid}`).get(),db.doc(`users/${uid}/childGrants/${childId}`).get()]);
 if(m.get('relationship')!=='parent'||m.get('status')!=='active'||g.get('status')!=='active'||!g.get('permissions')?.includes('children.read'))throw new HttpsError('permission-denied','Không có quyền xem trẻ');
}
export const getParentDocuments=onCall({region:'asia-southeast1'},async r=>{
 if(!r.auth)throw new HttpsError('unauthenticated','Cần đăng nhập');const uid=r.auth.uid,childId=r.data?.childId;
 if(typeof childId!=='string'||!childId||childId.includes('/')||childId.length>128)throw new HttpsError('invalid-argument','Trẻ không hợp lệ');
 await requirePublishedParent(uid,childId);const db=getFirestore();
 const groups=await Promise.all((['plans','reports'] as const).map(async kind=>{
 await requirePermission(uid,kind==='plans'?'plans.read':'reports.read',childId);
 const docs=await db.collection(kind).where('childId','==',childId).get();
 const result=await Promise.all(docs.docs.filter(d=>Number.isSafeInteger(d.get('publishedVersion'))&&d.get('publishedVersion')>0).map(async d=>{
 const version=d.get('publishedVersion'),v=await d.ref.collection('versions').doc(String(version)).get();
 if(!v.exists||v.get('version')!==version)return null;
 return {id:d.id,kind,version,month:String(d.get('month')??''),approvedAt:v.get('approvedAt')?.toMillis?.()??null,publishedAt:d.get('publishedAt')?.toMillis?.()??null};
 }));return result.filter(x=>x!==null);
 }));await requirePublishedParent(uid,childId);return {documents:groups.flat()};
});

// Return only the currently published snapshot, never the working draft.
export const getParentDocument=onCall({region:'asia-southeast1'},async r=>{
 if(!r.auth)throw new HttpsError('unauthenticated','Cần đăng nhập');
 const uid=r.auth.uid,{childId,kind,id,version}=r.data??{};
 if(typeof childId!=='string'||!childId||childId.includes('/')||childId.length>128||(kind!=='plans'&&kind!=='reports')||typeof id!=='string'||!id||id.includes('/')||id.length>500||!Number.isSafeInteger(version)||version<1)throw new HttpsError('invalid-argument','Yêu cầu không hợp lệ');
 await requirePublishedParent(uid,childId);
 await requirePermission(uid,kind==='plans'?'plans.read':'reports.read',childId);
 const db=getFirestore(),ref=db.collection(kind).doc(id),vr=ref.collection('versions').doc(String(version));
 return db.runTransaction(async tx=>{
  const [p,v,items,m,g,u]=await Promise.all([tx.get(ref),tx.get(vr),tx.get(vr.collection('items')),tx.get(db.doc(`childMemberships/${childId}:${uid}`)),tx.get(db.doc(`users/${uid}/childGrants/${childId}`)),tx.get(db.doc(`users/${uid}`))]);
  if(u.get('status')!=='active'||!u.get('roleIds')?.includes('parent')||m.get('relationship')!=='parent'||m.get('status')!=='active'||g.get('status')!=='active'||!g.get('permissions')?.includes('children.read')||!g.get('permissions')?.includes(kind==='plans'?'plans.read':'reports.read')||p.get('childId')!==childId||p.get('publishedVersion')!==version)throw new HttpsError('permission-denied','Tài liệu không còn được công bố');
  if(!v.exists||v.get('version')!==version||items.size!==v.get('itemCount')||items.size>200)throw new HttpsError('failed-precondition','Tài liệu không đầy đủ');
  const str=(x:unknown)=>typeof x==='string'?x:'';
  return {teacher:str(p.get('createdByName')),summary:kind==='reports'?str(v.get('summary')):'',items:items.docs.sort((a,b)=>(a.get('order')??0)-(b.get('order')??0)||a.id.localeCompare(b.id)).map(d=>{const x=d.data();return {id:d.id,fieldName:str(x.fieldName),level:String(x.level??'—'),content:str(x.content),strategy:str(x.strategy),supportLevel:str(x.supportLevel),...(kind==='reports'?{actualSupportLevel:str(x.actualSupportLevel),outcome:str(x.outcome),note:str(x.note)}:{})};})};
 });
});

// Phase 14.9.2: bounded parent list; legacy callable remains compatible.
export const getParentDocumentPage=onCall({region:'asia-southeast1'},async r=>{
 const uid=r.auth?.uid,{childId,kind,cursor,documentId}=r.data??{};
 if(!uid)throw new HttpsError('unauthenticated','Cần đăng nhập');
 if(typeof childId!=='string'||!childId||childId.includes('/')||childId.length>128||(kind!=='plans'&&kind!=='reports'))throw new HttpsError('invalid-argument','Yêu cầu không hợp lệ');
 const size=r.data?.size===3?3:12;
 const db=getFirestore(), permission=kind==='plans'?'plans.read':'reports.read';
 await requirePublishedParent(uid,childId);await requirePermission(uid,permission,childId);
 const signalRef=db.doc(`parentPublicationSignals/${childId}`);
 const token=(s:FirebaseFirestore.DocumentSnapshot)=>{const t=s.get('changedAt');return t?`${t.seconds}:${t.nanoseconds}`:'';};
 const before=token(await signalRef.get());
 const serialize=async(d:FirebaseFirestore.DocumentSnapshot)=>{
  const version=d.get('publishedVersion');if(!d.exists||d.get('childId')!==childId||d.get('archivedAt')||!Number.isSafeInteger(version)||version<1)return null;
  const meta=d.get('publishedMeta');let approvedAt:number|null=null;
  if(meta?.version===version){approvedAt=meta.approvedAt?.toMillis?.()??null;}
  else {const v=await d.ref.collection('versions').doc(String(version)).get();if(!v.exists||v.get('version')!==version)return null;approvedAt=v.get('approvedAt')?.toMillis?.()??null;}
  return {id:d.id,kind,version,month:String(d.get('month')??''),approvedAt,publishedAt:d.get('publishedAt')?.toMillis?.()??null};
 };
 let documents:Awaited<ReturnType<typeof serialize>>[]=[],next:null|{seconds:number;nanoseconds:number;id:string}=null;
 if(documentId!==undefined){if(typeof documentId!=='string'||!documentId||documentId.includes('/')||documentId.length>500)throw new HttpsError('invalid-argument','Tài liệu không hợp lệ');documents=[await serialize(await db.collection(kind).doc(documentId).get())];}
 else {
  let q=db.collection(kind).where('childId','==',childId).where('publishedAt','>',Timestamp.fromMillis(0)).orderBy('publishedAt','desc').orderBy(FieldPath.documentId(),'desc');
  if(cursor!=null){if(!Number.isSafeInteger(cursor.seconds)||!Number.isInteger(cursor.nanoseconds)||cursor.nanoseconds<0||cursor.nanoseconds>=1e9||typeof cursor.id!=='string'||!cursor.id||cursor.id.includes('/')||cursor.id.length>500)throw new HttpsError('invalid-argument','Trang không hợp lệ');q=q.startAfter(new Timestamp(cursor.seconds,cursor.nanoseconds),cursor.id);}
  const snap=await q.limit(size+1).get(),page=snap.docs.slice(0,size);documents=await Promise.all(page.map(serialize));
  if(snap.size>size){const last=page[page.length-1],t=last.get('publishedAt');next={seconds:t.seconds,nanoseconds:t.nanoseconds,id:last.id};}
 }
 await requirePublishedParent(uid,childId);await requirePermission(uid,permission,childId);
 if(before!==token(await signalRef.get()))throw new HttpsError('aborted','Tài liệu vừa thay đổi, vui lòng tải lại');
 return {documents:documents.filter(x=>x!==null),next,signal:before};
});
