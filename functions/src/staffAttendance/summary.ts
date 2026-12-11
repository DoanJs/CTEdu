import {effectiveEvents} from './effective';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {getFirestore,FieldValue,Timestamp} from 'firebase-admin/firestore';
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
 const eventMap=new Map(await Promise.all(records.docs.map(async d=>{const [raw,cor]=await Promise.all([d.ref.collection('events').get(),d.ref.collection('corrections').get()]);return [d.id,{events:effectiveEvents(raw.docs,cor.docs).map(e=>({id:e.id,shift:e.shift,action:e.action,recordedAt:e.recordedAt?.toMillis()??null,lateMinutes:e.lateMinutes??0,earlyMinutes:e.earlyMinutes??0,policyVersion:e.policyVersion??null,location:e.location??null,score:e.score??null,threshold:e.threshold??null,evidence:!!e.evidence?.objectKey,manual:!!e.manual})),corrections:cor.docs.map(c=>({id:c.id,mode:c.get('mode'),revision:c.get('revision'),shift:c.get('shift')}))}] as const})));
 const days=dates.map(date=>{const events=eventMap.get(date)?.events??[];const corrections=eventMap.get(date)?.corrections??[];const changes=history.filter(a=>localDay(a.get('createdAt').toMillis())===date);const prior=history.filter(a=>localDay(a.get('createdAt').toMillis())<date).at(-1);const current=assignments.docs.find(a=>a.id===u.id);const currentDay=date>=today;const assignment=currentDay?current?.data():prior?.get('after');const known=currentDay?!!current:!!prior&&!changes.length;const p=known&&assignment?.enabled?versions.get(assignment.policyId)?.find(v=>v.effectiveFrom<=date):undefined;const reliable=known&&(!assignment?.enabled||!!p);const weekday=new Date(`${date}T00:00:00Z`).getUTCDay()||7;
 const shifts=new Map<string,any>();for(const s of p?.shifts??[])if(s.weekday===weekday)shifts.set(s.id,s);for(const e of [...events,...corrections])if(e.shift?.id)shifts.set(e.shift.id,e.shift);
 return {date,future:date>today,known:reliable,shifts:Array.from(shifts.values()).map(s=>({...s,siteName:siteNames[s.siteId]??s.siteId,events:events.filter(e=>e.shift?.id===s.id),corrections:corrections.filter(e=>e.shift?.id===s.id)}))};});
 return {id:u.id,name:u.get('fullName')||u.get('displayName')||u.id,days};})));}
 return {rows,today};
});
export const getStaffAttendanceEvidence=onCall({...base,secrets:[media]},async r=>{await authorize(r.auth?.uid);const uid=id(r.data?.staffId),eventId=id(r.data?.eventId),date=r.data?.date;if(typeof date!=='string'||!/^20\d\d-\d\d-\d\d$/.test(date))throw new HttpsError('invalid-argument','Ngày không hợp lệ');const e=await db().doc(`staffAttendances/${uid}/days/${date}/events/${eventId}`).get();const key=e.get('evidence.objectKey');if(typeof key!=='string'||!key.startsWith(`CTEdu/staff-attendance/evidence/${uid}/${date.replace(/-/g,'/')}/`))throw new HttpsError('not-found','Không có ảnh minh chứng');const {s3,bucket}=storage();return {url:await getSignedUrl(s3,new GetObjectCommand({Bucket:bucket,Key:key}),{expiresIn:120})};});

export const correctStaffAttendance=onCall(base,async r=>{
 const actor=r.auth?.uid;await authorize(actor);const d=r.data??{},uid=id(d.staffId),shiftId=id(d.shiftId),date=d.date,action=d.action,mode=d.mode,reason=typeof d.reason==='string'?d.reason.trim():'';
 if(typeof date!=='string'||!/^20\d\d-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date>localDay(Date.now())||!['checkIn','checkOut'].includes(action)||!['manual','cancel','restore'].includes(mode)||reason.length<3||reason.length>500||!Number.isInteger(d.revision))throw new HttpsError('invalid-argument','Thông tin điều chỉnh không hợp lệ');
 const day=db().doc(`staffAttendances/${uid}/days/${date}`),key=`${shiftId}_${action}`,ref=day.collection('corrections').doc(key);
 await db().runTransaction(async tx=>{
 const [admin,user,assignment,history,raw,cor]=await Promise.all([tx.get(db().doc(`users/${actor}`)),tx.get(db().doc(`users/${uid}`)),tx.get(db().doc(`staffAttendanceAssignments/${uid}`)),tx.get(db().collection('staffAttendanceConfigAudit').where('action','==','assignment')),tx.get(day.collection('events')),tx.get(day.collection('corrections'))]);
 if(admin.get('status')!=='active'||!admin.get('globalPermissions')?.includes('users.manage')||!user.exists)throw new HttpsError('permission-denied','Không có quyền');
 const old=cor.docs.find(x=>x.id===key),original=raw.docs.find(x=>x.id===key),revision=old?.get('revision')??0;
 if(revision!==d.revision)throw new HttpsError('aborted','Dữ liệu đã thay đổi, tải lại bảng');
 const logs=history.docs.filter(x=>x.get('path')===`staffAttendanceAssignments/${uid}`&&x.get('createdAt')?.toMillis()).sort((a,b)=>a.get('createdAt').toMillis()-b.get('createdAt').toMillis());
 const prior=logs.filter(x=>localDay(x.get('createdAt').toMillis())<date).at(-1),known=date===localDay(Date.now())?assignment.exists:!!prior&&!logs.some(x=>localDay(x.get('createdAt').toMillis())===date),a=date===localDay(Date.now())?assignment.data():prior?.get('after');
 const policyId=original?.get('policyId')??old?.get('event.policyId')??a?.policyId;
 if(!policyId||(!original&&!old&&(!known||!a?.enabled)))throw new HttpsError('failed-precondition','Chưa xác định lịch phân công');
 const versions=await tx.get(db().collection(`staffAttendancePolicies/${id(policyId)}/versions`));const p=versions.docs.map(x=>x.data()).filter(x=>x.effectiveFrom<=date).sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom)||b.version-a.version).find(x=>original?x.version===original.get('policyVersion'):true);
 const shift=original?.get('shift')??old?.get('shift')??p?.shifts.find((s:any)=>s.id===shiftId&&s.weekday===(new Date(date).getUTCDay()||7));
 if(!shift||!p)throw new HttpsError('failed-precondition','Không xác định được ca');
 const effective=effectiveEvents(raw.docs,cor.docs),before=effective.find(x=>x.id===key)??null;
 if(mode==='cancel'&&!before||mode==='restore'&&!old)throw new HttpsError('failed-precondition','Không có lượt để thao tác');
 let event=null;
 if(mode==='manual'){
 if(typeof d.time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.time))throw new HttpsError('invalid-argument','Giờ không hợp lệ');
 const ms=Date.parse(`${date}T${d.time}:00+07:00`),minute=Number(d.time.slice(0,2))*60+Number(d.time.slice(3));if(ms>Date.now())throw new HttpsError('invalid-argument','Không bổ sung giờ tương lai');
 event={uid,day:date,shift,action,policyId,policyVersion:p.version,recordedAt:Timestamp.fromMillis(ms),lateMinutes:action==='checkIn'?Math.max(0,minute-shift.startMinute-(p.lateGraceMinutes??0)):0,earlyMinutes:action==='checkOut'?Math.max(0,shift.endMinute-minute-(p.earlyGraceMinutes??0)):0};
 }
 const after=mode==='manual'?event:mode==='restore'?original?.data()??null:null;
 const other=effective.find(x=>x.shift?.id===shiftId&&x.action!==action);if(after&&other&&((action==='checkIn'&&after.recordedAt.toMillis()>other.recordedAt.toMillis())||(action==='checkOut'&&after.recordedAt.toMillis()<other.recordedAt.toMillis())))throw new HttpsError('failed-precondition','Giờ vào phải trước giờ ra');
 tx.set(ref,{mode,revision:revision+1,shift,event,reason,actorId:actor,updatedAt:FieldValue.serverTimestamp()});tx.create(day.collection('audit').doc(),{key,mode,revision:revision+1,before,after,reason,actorId:actor,createdAt:FieldValue.serverTimestamp()});tx.set(day,{uid,date,updatedAt:FieldValue.serverTimestamp()},{merge:true});
 });return {ok:true};
});

// Day-scoped, paginated audit; never return raw biometric or storage metadata.
export const getStaffAttendanceAudit=onCall(base,async r=>{
 await authorize(r.auth?.uid);const uid=id(r.data?.staffId),date=r.data?.date;
 if(typeof date!=='string'||!/^20\d\d-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw new HttpsError('invalid-argument','Ngày không hợp lệ');
 const day=db().doc(`staffAttendances/${uid}/days/${date}`), logs=day.collection('audit');
 let query=logs.orderBy('createdAt','desc').limit(31);
 if(r.data?.cursor){const cursor=await logs.doc(id(r.data.cursor)).get();if(!cursor.exists)throw new HttpsError('invalid-argument','Trang không hợp lệ');query=query.startAfter(cursor);}
 const snap=await query.get(), page=snap.docs.slice(0,30);
 const actors=new Map(await Promise.all([...new Set(page.map(x=>String(x.get('actorId')??'')).filter(Boolean))].map(async actor=>{const u=await db().doc(`users/${id(actor)}`).get();return [actor,{name:u.get('fullName')||u.get('displayName')||actor,avatar:u.get('avatarUrl')||u.get('photoURL')||null}] as const;})));
 const original=new Map(await Promise.all([...new Set(page.map(x=>String(x.get('key'))))].map(async key=>{const e=await day.collection('events').doc(id(key)).get();return [key,e.get('evidence.objectKey')?e.get('recordedAt')?.toMillis()??null:null] as const;})));
 const project=(e:any)=>e?{time:e.recordedAt?.toMillis()??null,late:e.lateMinutes??0,early:e.earlyMinutes??0,manual:!!e.manual}:null;
 return {items:page.map(x=>{const a=x.data(),shift=a.after?.shift??a.before?.shift;return {id:x.id,key:a.key,mode:a.mode,revision:a.revision,reason:a.reason,actor:actors.get(a.actorId)??{name:'Không rõ',avatar:null},createdAt:a.createdAt?.toMillis()??null,before:project(a.before),after:project(a.after),shift:shift?{startMinute:shift.startMinute,endMinute:shift.endMinute}:null,originalTime:original.get(a.key)??null};}),cursor:snap.size>30?page.at(-1)?.id??null:null};
});
