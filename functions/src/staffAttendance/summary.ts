import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {getFirestore} from 'firebase-admin/firestore';
import {GetObjectCommand} from '@aws-sdk/client-s3';
import {getSignedUrl} from '@aws-sdk/s3-request-presigner';
import {base,media,storage,id} from './config';
const db=()=>getFirestore();
const localDay=(ms:number)=>new Date(ms+25200000).toISOString().slice(0,10);
async function authorize(uid?:string){if(!uid)throw new HttpsError('unauthenticated','Cần đăng nhập');const u=(await db().doc(`users/${uid}`).get()).data();if(u?.status!=='active'||!u.globalPermissions?.includes('users.manage'))throw new HttpsError('permission-denied','Không có quyền tổng hợp');}
export const getStaffAttendanceSummary=onCall({...base,memory:'512MiB'},async r=>{
 await authorize(r.auth?.uid);const month=r.data?.month;if(typeof month!=='string'||!/^20\d\d-(0[1-9]|1[0-2])$/.test(month))throw new HttpsError('invalid-argument','Tháng không hợp lệ');
 const today=localDay(Date.now()), [year,m]=month.split('-').map(Number), count=new Date(Date.UTC(year,m,0)).getUTCDate(), dates=Array.from({length:count},(_,i)=>`${month}-${String(i+1).padStart(2,'0')}`);
 const [users,assignments,audits,policies,sites]=await Promise.all([db().collection('users').get(),db().collection('staffAttendanceAssignments').get(),db().collection('staffAttendanceConfigAudit').where('action','==','assignment').get(),db().collection('staffAttendancePolicies').get(),db().collection('staffAttendanceSites').get()]);
 const people=users.docs.filter(u=>u.get('roleIds')?.some((x:string)=>['teacher','admin'].includes(x))||assignments.docs.some(a=>a.id===u.id));
 if(people.length>100)throw new HttpsError('resource-exhausted','Bản này hỗ trợ tối đa 100 nhân sự');
 const versions=new Map(await Promise.all(policies.docs.map(async p=>[p.id,(await p.ref.collection('versions').get()).docs.map(v=>v.data()).sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom)||b.version-a.version)] as const)));
 const siteNames=Object.fromEntries(sites.docs.map(s=>[s.id,s.get('name')??s.id]));
 const rows=[];
 for(let offset=0;offset<people.length;offset+=8){rows.push(...await Promise.all(people.slice(offset,offset+8).map(async u=>{
 const history=audits.docs.filter(a=>a.get('path')===`staffAttendanceAssignments/${u.id}`&&a.get('createdAt')?.toMillis()).sort((a,b)=>a.get('createdAt').toMillis()-b.get('createdAt').toMillis());
 const records=await db().collection(`staffAttendances/${u.id}/days`).where('date','>=',dates[0]).where('date','<=',dates[count-1]).get();
 const eventMap=new Map(await Promise.all(records.docs.map(async d=>[d.id,(await d.ref.collection('events').get()).docs.map(e=>({id:e.id,shift:e.get('shift'),action:e.get('action'),recordedAt:e.get('recordedAt')?.toMillis()??null,lateMinutes:e.get('lateMinutes')??0,earlyMinutes:e.get('earlyMinutes')??0,policyVersion:e.get('policyVersion')??null,location:e.get('location')??null,score:e.get('score')??null,threshold:e.get('threshold')??null,evidence:!!e.get('evidence.objectKey')}))] as const)));
 const days=dates.map(date=>{const events=eventMap.get(date)??[];const changes=history.filter(a=>localDay(a.get('createdAt').toMillis())===date);const prior=history.filter(a=>localDay(a.get('createdAt').toMillis())<date).at(-1);const current=assignments.docs.find(a=>a.id===u.id);const currentDay=date>=today;const assignment=currentDay?current?.data():prior?.get('after');const known=currentDay?!!current:!!prior&&!changes.length;const p=known&&assignment?.enabled?versions.get(assignment.policyId)?.find(v=>v.effectiveFrom<=date):undefined;const reliable=known&&(!assignment?.enabled||!!p);const weekday=new Date(`${date}T00:00:00Z`).getUTCDay()||7;
 const shifts=new Map<string,any>();for(const s of p?.shifts??[])if(s.weekday===weekday)shifts.set(s.id,s);for(const e of events)if(e.shift?.id)shifts.set(e.shift.id,e.shift);
 return {date,future:date>today,known:reliable,shifts:Array.from(shifts.values()).map(s=>({...s,siteName:siteNames[s.siteId]??s.siteId,events:events.filter(e=>e.shift?.id===s.id)}))};});
 return {id:u.id,name:u.get('fullName')||u.get('displayName')||u.id,days};})));}
 return {rows,today};
});
export const getStaffAttendanceEvidence=onCall({...base,secrets:[media]},async r=>{await authorize(r.auth?.uid);const uid=id(r.data?.staffId),eventId=id(r.data?.eventId),date=r.data?.date;if(typeof date!=='string'||!/^20\d\d-\d\d-\d\d$/.test(date))throw new HttpsError('invalid-argument','Ngày không hợp lệ');const e=await db().doc(`staffAttendances/${uid}/days/${date}/events/${eventId}`).get();const key=e.get('evidence.objectKey');if(typeof key!=='string'||!key.startsWith(`CTEdu/staff-attendance/evidence/${uid}/${date.replace(/-/g,'/')}/`))throw new HttpsError('not-found','Không có ảnh minh chứng');const {s3,bucket}=storage();return {url:await getSignedUrl(s3,new GetObjectCommand({Bucket:bucket,Key:key}),{expiresIn:120})};});
