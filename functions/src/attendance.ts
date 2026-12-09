import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {personName} from './personName';
const region='asia-southeast1';
const validId=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const hours=[0.5,1,1.5,2,2.5,3];
export const getAttendanceTeachers=onCall({region},async r=>{
 if(!r.auth)throw new HttpsError('unauthenticated','Cần đăng nhập');
 const db=getFirestore(),u=await db.doc(`users/${r.auth.uid}`).get();
 if(u.get('status')!=='active'||(!u.get('roleIds')?.includes('teacher')&&!u.get('globalPermissions')?.includes('attendance.write')))throw new HttpsError('permission-denied','Không có quyền');
 const s=await db.collection('users').where('roleIds','array-contains','teacher').get();
 return {teachers:s.docs.filter(d=>d.get('status')==='active').map(d=>({id:d.id,name:personName(d)}))};
});
export const saveAttendance=onCall({region},async r=>{
 if(!r.auth)throw new HttpsError('unauthenticated','Cần đăng nhập');
 const uid=r.auth.uid,{childId,date,status,revision,allocations=[]}=r.data??{};
 if(!validId(childId)||typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||!['present','absent','excused','unmarked','boarding'].includes(status)||!Number.isSafeInteger(revision)||revision<0||!Array.isArray(allocations)||allocations.length>6)throw new HttpsError('invalid-argument','Dữ liệu không hợp lệ');
 if(date>today())throw new HttpsError('invalid-argument','Không điểm danh ngày tương lai');
 type Allocation={teacherId:string;hours:number;boarding:boolean};
 const a:Allocation[]=allocations.map((x:any)=>{if(!validId(x?.teacherId)||typeof x.boarding!=='boolean'||(x.boarding?x.hours!==0:!hours.includes(x.hours)))throw new HttpsError('invalid-argument','Giờ dạy không hợp lệ');return {teacherId:x.teacherId,hours:x.hours,boarding:x.boarding};});
 const total=a.reduce((s,x)=>s+x.hours,0);
 if(new Set(a.map(x=>x.teacherId)).size!==a.length|| (status==='present'?(total<=0||total>3||a.some(x=>x.boarding)):status==='boarding'?(a.length!==1||!a[0].boarding):a.length!==0))throw new HttpsError('invalid-argument','Phân bổ giờ dạy không hợp lệ');
 const db=getFirestore(),ref=db.doc(`attendances/${childId}/days/${date}`),privateRef=db.doc(`attendances/${childId}/teaching/${date}`);
 await db.runTransaction(async t=>{
 const [u,c,g,m,old,previous,lock,...teachers]=await Promise.all([t.get(db.doc(`users/${uid}`)),t.get(db.doc(`children/${childId}`)),t.get(db.doc(`users/${uid}/childGrants/${childId}`)),t.get(db.doc(`childMemberships/${childId}:${uid}`)),t.get(ref),t.get(privateRef),t.get(db.doc(`attendances/${childId}/substituteDays/${date}`)),...a.map(x=>t.get(db.doc(`users/${x.teacherId}`)))]);
 if(!c.exists)throw new HttpsError('not-found','Không tìm thấy trẻ');
 const admin=u.get('globalPermissions')?.includes('attendance.write');
 const teacher=u.get('roleIds')?.includes('teacher')&&g.get('status')==='active'&&g.get('permissions')?.includes('children.read')&&m.get('status')==='active'&&m.get('relationship')==='teacher';
 if(u.get('status')!=='active'||(!admin&&!teacher))throw new HttpsError('permission-denied','Không có quyền điểm danh');
 if(lock.get('active')||lock.get('completed'))throw new HttpsError('failed-precondition','Ngày có ca dạy thay, quản lý tại mục Dạy thay');
 if(!admin&&a.some(x=>x.teacherId!==uid))throw new HttpsError('permission-denied','Hãy tạo yêu cầu dạy thay');
 if(teachers.some(x=>x.get('status')!=='active'||!x.get('roleIds')?.includes('teacher')))throw new HttpsError('failed-precondition','Giáo viên nhận dạy không còn hoạt động');
 if((old.get('revision')??0)!==revision)throw new HttpsError('aborted','Dữ liệu đã thay đổi. Vui lòng mở lại.');
 t.set(ref,{date,status,hours:total,revision:revision+1});
 t.set(privateRef,{date,revision:revision+1,allocations:a.map((x,i)=>({...x,teacherName:personName(teachers[i])}))});
 t.create(db.collection('auditLogs').doc(),{action:'attendance.write',childId,date,previousStatus:old.get('status')??'unmarked',status,previousHours:old.get('hours')??null,hours:total,previousAllocations:previous.get('allocations')??[],allocations:a.map((x,i)=>({...x,teacherName:personName(teachers[i])})),actorId:uid,actorName:personName(u),childName:String(c.get('name')||'Chưa cập nhật tên trẻ'),createdAt:FieldValue.serverTimestamp()});
 });return {ok:true};
});

// Resolve only identities referenced by the latest attendance audit records.
export const getAttendanceHistoryNames=onCall({region},async r=>{
 if(!r.auth)throw new HttpsError('unauthenticated','Cần đăng nhập');
 const db=getFirestore(),u=await db.doc(`users/${r.auth.uid}`).get();
 if(u.get('status')!=='active'||!u.get('globalPermissions')?.includes('audit.read'))throw new HttpsError('permission-denied','Không có quyền');
 const logs=await db.collection('auditLogs').where('action','==','attendance.write').orderBy('createdAt','desc').limit(100).get();
 const resolve=async (col:string,field:string)=>{const ids=[...new Set(logs.docs.flatMap(d=>field==='actorId'?[d.get(field),d.get('fromTeacherId'),...(d.get('allocations')??[]).map((a:any)=>a.teacherId)]:[d.get(field)]).filter(validId))];if(!ids.length)return {};const docs=await db.getAll(...ids.map(id=>db.collection(col).doc(id)));return Object.fromEntries(docs.map(d=>[d.id,col==='users'?personName(d):String(d.get('name')||'Chưa cập nhật tên trẻ')]));};
 const [children,teachers]=await Promise.all([resolve('children','childId'),resolve('users','actorId')]);return {children,teachers};
});
