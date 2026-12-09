import {getFirestore,FieldPath,Timestamp} from 'firebase-admin/firestore';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {requirePermission} from './security/access';
const actions=['users.adminAccess','users.create','users.edit','users.status','users.register','children.assign','children.revoke','children.create','children.update'];
export const getAdminAudit=onCall({region:'asia-southeast1'},async r=>{
 if(!r.auth)throw new HttpsError('unauthenticated','Cần đăng nhập');
 await requirePermission(r.auth.uid,'users.manage');
 const db=getFirestore(),d=r.data??{};const action=d.action;
 if(action&& !actions.includes(action))throw new HttpsError('invalid-argument','Thao tác không hợp lệ');
 let q=db.collection('auditLogs').where('action','in',action?[action]:actions).orderBy('createdAt','desc').orderBy(FieldPath.documentId(),'desc');
 if(d.month){if(typeof d.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.month))throw new HttpsError('invalid-argument','Tháng không hợp lệ');const start=new Date(`${d.month}-01T00:00:00+07:00`);const [year,month]=d.month.split('-').map(Number);const next=new Date(Date.UTC(year,month,1)-7*3600000);q=q.where('createdAt','>=',Timestamp.fromDate(start)).where('createdAt','<',Timestamp.fromDate(next));}
 if(d.cursor){const c=d.cursor;if(!Number.isInteger(c.seconds)||!Number.isInteger(c.nanoseconds)||c.nanoseconds<0||c.nanoseconds>=1e9||typeof c.id!=='string'||!c.id||c.id.includes('/'))throw new HttpsError('invalid-argument','Con trỏ không hợp lệ');q=q.startAfter(new Timestamp(c.seconds,c.nanoseconds),c.id);}
 const snap=await q.limit(26).get(),docs=snap.docs.slice(0,25);const refs=new Set<string>();for(const x of docs){for(const [field,col] of [['actorId','users'],['userId','users'],['childId','children']]){const v=x.get(field);if(typeof v==='string'&&v&&!v.includes('/'))refs.add(`${col}/${v}`);}}
 const names=new Map<string,string>();if(refs.size){for(const s of await db.getAll(...Array.from(refs,p=>db.doc(p))))names.set(s.ref.path,s.get('fullName')||s.get('displayName')||s.get('name')||'Chưa xác định');}
 const safe=(v:unknown)=>{if(!v||typeof v!=='object')return null;const out:Record<string,string>={};for(const k of ['fullName','displayName','status','name','birthDate','relationship','role']){const val=(v as Record<string,unknown>)[k];if(typeof val==='string')out[k]=val;}return out;};
 const rows=docs.map(x=>({id:x.id,action:x.get('action'),at:x.get('createdAt')?.toMillis(),actorId:x.get('actorId')??'',actorName:names.get(`users/${x.get('actorId')}`)??'Chưa xác định',userName:names.get(`users/${x.get('userId')}`)??'',childName:names.get(`children/${x.get('childId')}`)??'',before:safe(x.get('before')),after:safe(x.get('after'))}));const last=docs.at(-1),ts=last?.get('createdAt');return {rows,next:snap.size>25&&last&&ts?{id:last.id,seconds:ts.seconds,nanoseconds:ts.nanoseconds}:null};
});
