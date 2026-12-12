import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {calculate,defaultWeekdays,monthDates,previousMonth,weekdaysOf,type Service,type Attendance} from './calculation';
const region='asia-southeast1';
async function admin(uid?:string){if(!uid)throw new HttpsError('unauthenticated','Cần đăng nhập');const u=await getFirestore().doc(`users/${uid}`).get();if(u.get('status')!=='active'||!u.get('roleIds')?.includes('admin')||!u.get('globalPermissions')?.includes('users.manage'))throw new HttpsError('permission-denied','Chỉ quản trị viên');return uid;}
function validateMonth(m:unknown){try{if(typeof m!=='string')throw Error();monthDates(m);const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit'}).format(new Date());if(previousMonth(m)>=now)throw Error();return m;}catch{throw new HttpsError('invalid-argument','Tháng không hợp lệ hoặc tháng đối soát chưa kết thúc');}}
function id(v:unknown){if(typeof v!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(v))throw new HttpsError('invalid-argument','Mã trẻ không hợp lệ');return v;}
type AdditionalItem={id:string;name:string;type:'add'|'subtract';amount:number};
function additional(raw:unknown):AdditionalItem[]{
 if(!Array.isArray(raw)||raw.length>30)throw new HttpsError('invalid-argument','Tối đa 30 khoản phát sinh');
 const seen=new Set<string>();return raw.map(x=>{if(!x||typeof x.id!=='string'||!x.id||x.id.length>128||seen.has(x.id)||typeof x.name!=='string'||!x.name.trim()||x.name.trim().length>120||!['add','subtract'].includes(x.type)||!Number.isSafeInteger(x.amount)||x.amount<=0||x.amount>1000000000)throw new HttpsError('invalid-argument','Khoản phát sinh không hợp lệ');seen.add(x.id);return {id:x.id,name:x.name.trim(),type:x.type,amount:x.amount};});
}
const net=(xs:AdditionalItem[])=>xs.reduce((n,x)=>n+(x.type==='add'?x.amount:-x.amount),0);
async function compute(childId:string,month:string,week:number[]){const db=getFirestore(),ref=db.doc(`children/${childId}`),prev=previousMonth(month);const [child,versions,attendance]=await Promise.all([ref.get(),ref.collection('serviceVersions').get(),db.collection(`attendances/${childId}/days`).where('date','>=',prev+'-01').where('date','<=',monthDates(prev).at(-1)).get()]);if(!child.exists)throw Error('Không tìm thấy trẻ');return {childId,childName:String(child.get('name')??''),...calculate(month,week,versions.docs.map(d=>d.data() as Service),attendance.docs.map(d=>({...d.data(),date:d.id} as Attendance)))};}
export const previewFeeCalculation=onCall({region},async r=>{await admin(r.auth?.uid);const month=validateMonth(r.data?.month),childId=id(r.data?.childId);try{return await compute(childId,month,weekdaysOf(r.data?.weekdays??defaultWeekdays));}catch(e){throw new HttpsError('failed-precondition',e instanceof Error?e.message:'Không thể tính học phí');}});
// Atomic monthly publication: archive the live snapshot before replacing it.
async function publish(month:string,uid:string,restore?:number){
 const db=getFirestore(),head=db.doc(`feeMonths/${month}`),live=db.collection('feeReceipts').where('month','==',month);
 return db.runTransaction(async tx=>{
  const [meta,current]=await Promise.all([tx.get(head),tx.get(live)]);
  const oldVersion=Number(meta.get('activeVersion')??(current.empty?0:1)),version=oldVersion+1;
  const old=new Map(current.docs.map(d=>[String(d.get('childId')),d]));
  const next=new Map<string,Record<string,unknown>>();
  if(restore!==undefined){
   if(!Number.isSafeInteger(restore)||restore<1||restore>=oldVersion)throw new HttpsError('invalid-argument','Version không hợp lệ');
   const source=head.collection('versions').doc(`v${restore}`);
   const [info,rows]=await Promise.all([tx.get(source),tx.get(source.collection('receipts'))]);
   if(!info.exists)throw new HttpsError('not-found','Không có version');
   for(const d of rows.docs){const current=old.get(d.id)?.data();next.set(d.id,{...d.data(),paymentStatus:current?.paymentStatus??'unpaid',paidAmount:current?.paidAmount??0,paidAt:current?.paidAt??null,paidBy:current?.paidBy??null});}
  }else{
   const children=await tx.get(db.collection('children').where('status','==','active'));
   const failed:{childId:string;name:string;reason:string}[]=[];
   for(let i=0;i<children.docs.length;i+=8)await Promise.all(children.docs.slice(i,i+8).map(async child=>{
    const previous=old.get(child.id)?.data();
    if(previous?.paymentStatus==='paid'){next.set(child.id,previous);return;}
    try{const data=await compute(child.id,month,previous?.weekdays??defaultWeekdays);const adjustmentAmount=Number(previous?.adjustmentAmount??0);next.set(child.id,{...data,...(Array.isArray(previous?.additionalItems)?{additionalItems:previous.additionalItems}:{}),adjustmentAmount,adjustmentReason:previous?.adjustmentReason??'',totalAmount:data.totalAmount+adjustmentAmount,paymentStatus:'unpaid',createdAt:previous?.createdAt??FieldValue.serverTimestamp(),createdBy:previous?.createdBy??uid});}
    catch(e){failed.push({childId:child.id,name:String(child.get('name')??''),reason:e instanceof Error?e.message:'Không thể tính'});}
   }));
   if(failed.length)return {created:0,existing:current.size,failed,version:oldVersion};
  }
  // Never roll back a paid receipt or discard a previously issued receipt silently.
  for(const [childId,d] of old)if(d.get('paymentStatus')==='paid'||(restore===undefined&&!next.has(childId)))next.set(childId,d.data());
  if(current.size+next.size+current.docs.filter(d=>!next.has(String(d.get('childId')))).length+2>450)throw new HttpsError('resource-exhausted','Quá nhiều phiếu cho một lần cập nhật an toàn');
  if(oldVersion){const archive=head.collection('versions').doc(`v${oldVersion}`);tx.create(archive,{version:oldVersion,createdAt:meta.get('createdAt')??FieldValue.serverTimestamp(),createdBy:meta.get('createdBy')??uid,action:meta.get('action')??'legacy',restoredFrom:meta.get('restoredFrom')??null,count:current.size});for(const [childId,d] of old)tx.create(archive.collection('receipts').doc(childId),d.data());}
  for(const [childId,d] of old)if(!next.has(childId))tx.delete(d.ref);
  for(const [childId,data] of next)tx.set(db.doc(`feeReceipts/${childId}_${month}`),{...data,month,childId,feeVersion:version,revision:Number(old.get(childId)?.get('revision')??0)+1,updatedAt:FieldValue.serverTimestamp(),updatedBy:uid});
  tx.set(head,{activeVersion:version,latestVersion:version,createdAt:FieldValue.serverTimestamp(),createdBy:uid,action:restore===undefined?'generate':'restore',restoredFrom:restore??null,count:next.size});
  return {created:next.size,existing:0,failed:[],version};
 });
}
export const generateFeeReceipts=onCall({region,timeoutSeconds:540,memory:'512MiB'},async r=>publish(validateMonth(r.data?.month),await admin(r.auth?.uid)));
export const restoreFeeVersion=onCall({region,timeoutSeconds:540,memory:'512MiB'},async r=>publish(validateMonth(r.data?.month),await admin(r.auth?.uid),(()=>{const v=r.data?.version;if(!Number.isSafeInteger(v)||v<1)throw new HttpsError('invalid-argument','Version không hợp lệ');return v;})()));
export const getFeeVersionHistory=onCall({region},async r=>{await admin(r.auth?.uid);const month=validateMonth(r.data?.month),db=getFirestore(),head=db.doc(`feeMonths/${month}`);const [m,h]=await Promise.all([head.get(),head.collection('versions').orderBy('version','desc').get()]);const pack=(v:Record<string,any>)=>({...v,createdAt:v.createdAt?.toDate?.().toISOString()??null});return {activeVersion:m.get('activeVersion')??0,versions:[...(m.exists?[pack({...m.data(),version:m.get('activeVersion')})]:[]),...h.docs.map(d=>pack(d.data()))]};});
export const getFeeVersionReceipts=onCall({region},async r=>{await admin(r.auth?.uid);const month=validateMonth(r.data?.month),version=r.data?.version;if(!Number.isSafeInteger(version)||version<1)throw new HttpsError('invalid-argument','Version không hợp lệ');const db=getFirestore(),ref=db.doc(`feeMonths/${month}/versions/v${version}`);if(!(await ref.get()).exists)throw new HttpsError('not-found','Không có version');const rows=await ref.collection('receipts').get();return {rows:rows.docs.map(d=>({...d.data(),id:d.id}))};});

// Recompute on the server; never trust totals submitted by the browser.
export const updateFeeReceipt=onCall({region},async r=>{
 const uid=await admin(r.auth?.uid),month=validateMonth(r.data?.month),childId=id(r.data?.childId);
 const additionalItems=additional(r.data?.additionalItems);
 const revision=r.data?.revision, adjustmentAmount=net(additionalItems), reason=typeof r.data?.reason==='string'?r.data.reason.trim():'';
 if(!Number.isSafeInteger(revision)||revision<1||!Number.isSafeInteger(adjustmentAmount)||Math.abs(adjustmentAmount)>1000000000||!reason||reason.length>500)throw new HttpsError('invalid-argument','Cần phiên bản phiếu, số tiền hợp lệ và lý do chỉnh sửa');
 let data:Awaited<ReturnType<typeof compute>>;
 try{data=await compute(childId,month,weekdaysOf(r.data?.weekdays));}catch(e){throw new HttpsError('failed-precondition',e instanceof Error?e.message:'Không thể tính học phí');}
 const db=getFirestore(),ref=db.doc(`feeReceipts/${childId}_${month}`);
 return db.runTransaction(async tx=>{
  const old=await tx.get(ref);
  if(!old.exists)throw new HttpsError('not-found','Phiếu không tồn tại');
  if(old.get('paymentStatus')!=='unpaid')throw new HttpsError('failed-precondition','Không thể sửa phiếu đã thanh toán');
  if(old.get('revision')!==revision)throw new HttpsError('aborted','Phiếu đã thay đổi. Vui lòng mở lại');
  const next={...data,additionalItems,adjustmentAmount,adjustmentReason:reason,totalAmount:data.totalAmount+adjustmentAmount,revision:revision+1};
  tx.update(ref,{...next,updatedAt:FieldValue.serverTimestamp(),updatedBy:uid});
  tx.create(ref.collection('audit').doc(),{action:'edit',actor:uid,at:FieldValue.serverTimestamp(),reason,feeVersion:old.get('feeVersion')??1,before:{weekdays:old.get('weekdays'),totalAmount:old.get('totalAmount'),adjustmentAmount:old.get('adjustmentAmount')??0,additionalItems:old.get('additionalItems')??[]},after:{weekdays:next.weekdays,totalAmount:next.totalAmount,adjustmentAmount,additionalItems}});
  return next;
 });
});

// Payment and audit are server-only; receipt and event commit together.
export const setFeePayment=onCall({region},async r=>{
 const uid=await admin(r.auth?.uid),month=validateMonth(r.data?.month),childId=id(r.data?.childId),paid=r.data?.paid,revision=r.data?.revision,reason=String(r.data?.reason??'').trim();
 if(typeof paid!=='boolean'||!Number.isSafeInteger(revision)||(!paid&&!reason)||reason.length>500)throw new HttpsError('invalid-argument','Thông tin thanh toán không hợp lệ');
 const db=getFirestore(),ref=db.doc(`feeReceipts/${childId}_${month}`);
 return db.runTransaction(async tx=>{const old=await tx.get(ref);if(!old.exists||old.get('revision')!==revision)throw new HttpsError('aborted','Phiếu đã thay đổi, vui lòng mở lại');
 const status=paid?'paid':'unpaid';if(old.get('paymentStatus')===status)return {changed:false};
 const amount=Number(old.get('totalAmount'));if(paid&&(!Number.isSafeInteger(amount)||amount<0))throw new HttpsError('failed-precondition','Số tiền cần đối soát');
 const next={paymentStatus:status,paidAmount:paid?amount:0,paidAt:paid?FieldValue.serverTimestamp():null,paidBy:paid?uid:null,revision:revision+1,updatedAt:FieldValue.serverTimestamp(),updatedBy:uid};
 tx.update(ref,next);tx.create(ref.collection('audit').doc(),{action:paid?'payment':'cancelPayment',reason,actor:uid,at:FieldValue.serverTimestamp(),before:{paymentStatus:old.get('paymentStatus'),paidAmount:old.get('paidAmount')??0},after:{paymentStatus:status,paidAmount:next.paidAmount},feeVersion:old.get('feeVersion')??1});return {changed:true};});
});
export const getFeeReceiptAudit=onCall({region},async r=>{await admin(r.auth?.uid);const month=validateMonth(r.data?.month),childId=id(r.data?.childId),db=getFirestore();const rows=await db.doc(`feeReceipts/${childId}_${month}`).collection('audit').orderBy('at','desc').limit(100).get();return {rows:await Promise.all(rows.docs.map(async d=>{const a=d.data(),u=await db.doc(`users/${a.actor}`).get();return {...a,id:d.id,actorName:u.get('fullName')??u.get('displayName')??a.actor,at:a.at?.toDate?.().toISOString()??null};}))};});
