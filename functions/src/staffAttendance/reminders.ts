import {onSchedule} from 'firebase-functions/v2/scheduler';
import {onDocumentCreated} from 'firebase-functions/v2/firestore';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {createHash} from 'node:crypto';
import {effectiveEvents} from './effective';
const region='asia-southeast1', db=()=>getFirestore();
// Server kill switch; no client write access required.
const enabled=true;
const config={before:10,missingIn:5,missingOut:10,window:15,adminMinute:23*60+45};
const staff=(u:any)=>u?.status==='active'&&u.roleIds?.some((r:string)=>['teacher','admin'].includes(r));
async function emit(uid:string,key:string,type:string,title:string,admin=false){
 const user=db().doc(`users/${uid}`), ref=user.collection('notifications').doc(createHash('sha256').update(key).digest('hex'));
 await db().runTransaction(async tx=>{const [u,n]=await Promise.all([tx.get(user),tx.get(ref)]);if(n.exists||!(admin?u.get('status')==='active'&&u.get('globalPermissions')?.includes('users.manage'):staff(u.data())))return;
 tx.create(ref,{type:`staff.${type}`,title,kind:admin?'staffAttendanceAdmin':'staffAttendance',entityId:uid,childId:'',createdAt:FieldValue.serverTimestamp(),readAt:null});});
}
const hh=(m:number)=>`${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
export const remindStaffAttendance=onSchedule({region,schedule:'*/5 * * * *',timeZone:'Asia/Ho_Chi_Minh',timeoutSeconds:240,maxInstances:1},async()=>{
 if(!enabled)return;
 const now=new Date(Date.now()+25200000),day=now.toISOString().slice(0,10),minute=now.getUTCHours()*60+now.getUTCMinutes(),weekday=now.getUTCDay()||7;
 const [assignments,users]=await Promise.all([db().collection('staffAttendanceAssignments').where('enabled','==',true).get(),db().collection('users').where('status','==','active').get()]);
 const people=new Map(users.docs.map(u=>[u.id,u.data()]));
 const policies=new Map(await Promise.all([...new Set(assignments.docs.map(a=>String(a.get('policyId'))))].map(async id=>{const q=await db().collection(`staffAttendancePolicies/${id}/versions`).where('effectiveFrom','<=',day).orderBy('effectiveFrom','desc').get();return [id,q.docs.map(v=>v.data()).sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom)||b.version-a.version)[0]] as const;})));
 const incomplete:string[]=[];
 const due=(m:number)=>minute>=Math.max(0,m)&&minute<m+config.window;
 for(let i=0;i<assignments.size;i+=8)await Promise.all(assignments.docs.slice(i,i+8).map(async a=>{
 if(!staff(people.get(a.id)))return;const p=policies.get(String(a.get('policyId')));if(!p)return;
 const shifts=(p.shifts??[]).filter((s:any)=>s.weekday===weekday);if(!shifts.length)return;
 const endDay=due(config.adminMinute);if(!endDay&&!shifts.some((s:any)=>due(s.startMinute-config.before)||due(s.startMinute+config.missingIn)||due(s.endMinute)||due(s.endMinute+config.missingOut)))return;
 const root=db().doc(`staffAttendances/${a.id}/days/${day}`),[raw,cor]=await Promise.all([root.collection('events').get(),root.collection('corrections').get()]);const done=new Set(effectiveEvents(raw.docs,cor.docs).map(e=>e.id));
 for(const s of shifts){const key=`staff:${a.id}:${day}:${p.version}:${s.id}`,inside=done.has(`${s.id}_checkIn`),outside=done.has(`${s.id}_checkOut`);
 if(!inside&&due(s.startMinute-config.before)&&minute<s.startMinute)await emit(a.id,key+':before','before',`Sắp đến giờ vào ca ${hh(s.startMinute)}.`);
 if(!inside&&due(s.startMinute+config.missingIn))await emit(a.id,key+':in','missingIn',`Bạn chưa chấm công vào ca ${hh(s.startMinute)}.`);
 if(inside&&!outside&&due(s.endMinute)&&minute<s.endMinute+config.missingOut)await emit(a.id,key+':out','checkout',`Đã đến giờ chấm công ra ca ${hh(s.endMinute)}.`);
 if(!outside&&due(s.endMinute+config.missingOut))await emit(a.id,key+':missingOut','missingOut',`Bạn còn thiếu lượt ra ca ${hh(s.endMinute)}. Kiểm tra các lượt trước.`);
 }
 if(endDay&&shifts.some((s:any)=>s.endMinute<=minute&&(!done.has(`${s.id}_checkIn`)||!done.has(`${s.id}_checkOut`))))incomplete.push(a.id);
 }));
 if(incomplete.length)await Promise.all(users.docs.filter(u=>u.get('globalPermissions')?.includes('users.manage')).map(u=>emit(u.id,`staff:admin:${u.id}:${day}`,'daily','Có nhân sự chưa hoàn thành chấm công. Vui lòng kiểm tra bảng tổng hợp.',true)));
});
export const notifyStaffAttendanceCorrection=onDocumentCreated({region,document:'staffAttendances/{uid}/days/{date}/audit/{auditId}',retry:true},async e=>{
 if(!enabled||!e.data)return;const {uid,date,auditId}=e.params;const mode=e.data.get('mode');if(!['manual','cancel','restore'].includes(mode))return;
 await emit(uid,`staff:correction:${uid}:${date}:${auditId}`,'correction',`Quản trị viên đã điều chỉnh chấm công ngày ${date.split('-').reverse().join('/')}.`);
});
