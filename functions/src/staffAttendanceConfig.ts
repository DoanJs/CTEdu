import {getFirestore, FieldValue} from 'firebase-admin/firestore';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
const fail=(message:string):never=>{throw new HttpsError('invalid-argument',message)};
function id(v:unknown):string {if(typeof v!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(v))return fail('ID không hợp lệ');return v;}
function text(v:unknown):string {if(typeof v!=='string'||!v.trim()||v.length>200)return fail('Tên không hợp lệ');return v.trim();}
function num(v:unknown,min:number,max:number):number {if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)return fail('Giá trị ngoài phạm vi');return v;}
function date(v:unknown):string {if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)return fail('Ngày không hợp lệ');return v;}
export const manageStaffAttendanceConfig=onCall({region:'asia-southeast1'},async req=>{
 const uid=req.auth?.uid;if(!uid)throw new HttpsError('unauthenticated','Cần đăng nhập');
 const db=getFirestore(),d=req.data??{};
 return db.runTransaction(async tx=>{
 const actor=(await tx.get(db.doc(`users/${uid}`))).data();
 if(actor?.status!=='active'||!actor.globalPermissions?.includes('users.manage'))throw new HttpsError('permission-denied','Không có quyền cấu hình');
 const stamp={updatedAt:FieldValue.serverTimestamp(),updatedBy:uid};
 let path:string;let value:Record<string,unknown>;let before:Record<string,unknown>|null=null;
 if(d.action==='site'){
 path=`staffAttendanceSites/${id(d.id)}`;
 if(typeof d.active!=='boolean')return fail('Trạng thái không hợp lệ');
 value={name:text(d.name),latitude:num(d.latitude,-90,90),longitude:num(d.longitude,-180,180),radiusMeters:num(d.radiusMeters,20,1000),maxAccuracyMeters:num(d.maxAccuracyMeters,10,200),active:d.active,...stamp};
 }else if(d.action==='policy'){
 const policyId=id(d.id),root=db.doc(`staffAttendancePolicies/${policyId}`),old=await tx.get(root);
 const version=(old.get('latestVersion')??0)+1;
 if(d.expectedVersion!==version-1)throw new HttpsError('aborted','Phiên bản đã thay đổi');
 const effectiveFrom=date(d.effectiveFrom),today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
 if(effectiveFrom<today|| (old.exists&&effectiveFrom<old.get('latestEffectiveFrom')))return fail('Ngày hiệu lực không được hồi tố');
 if(!Array.isArray(d.shifts)||d.shifts.length<1||d.shifts.length>14)return fail('Cần 1–14 ca');
 const shifts: {id:string;weekday:number;startMinute:number;endMinute:number;siteId:string}[]=d.shifts.map((s:any)=>{const weekday=num(s.weekday,1,7),startMinute=num(s.startMinute,0,1439),endMinute=num(s.endMinute,1,1440);if(![weekday,startMinute,endMinute].every(Number.isInteger)||startMinute>=endMinute)return fail('Ca không hợp lệ');return {id:id(s.id),weekday,startMinute,endMinute,siteId:id(s.siteId)};});
 for(let i=0;i<shifts.length;i++)for(let j=i+1;j<shifts.length;j++){const a=shifts[i],b=shifts[j];if(a.id===b.id||(a.weekday===b.weekday&&a.startMinute<b.endMinute&&b.startMinute<a.endMinute))return fail('Ca trùng hoặc chồng lấn');}
 for(const site of new Set<string>(shifts.map((s:any)=>s.siteId))){if((await tx.get(db.doc(`staffAttendanceSites/${site}`))).get('active')!==true)return fail('Cơ sở chưa hoạt động');}
 path=`${root.path}/versions/v${version}`;value={version,effectiveFrom,shifts,lateGraceMinutes:num(d.lateGraceMinutes,0,120),earlyGraceMinutes:num(d.earlyGraceMinutes,0,120),timezone:'Asia/Ho_Chi_Minh',...stamp};
 tx.set(root,{name:text(d.name),latestVersion:version,latestEffectiveFrom:effectiveFrom,...stamp},{merge:true});
 tx.create(db.doc(path),value);
 }else if(d.action==='assignment'){
 const staffId=id(d.staffId),policyId=id(d.policyId),staff=(await tx.get(db.doc(`users/${staffId}`))).data();
 if(staff?.status!=='active'||!staff.roleIds?.some((r:string)=>r==='teacher'||r==='admin'))return fail('Nhân sự không hợp lệ');
 if(typeof d.enabled!=='boolean')return fail('Trạng thái không hợp lệ');
 if(!(await tx.get(db.doc(`staffAttendancePolicies/${policyId}`))).exists)return fail('Không tìm thấy quy định');
 path=`staffAttendanceAssignments/${staffId}`;before=(await tx.get(db.doc(path))).data()??null;value={staffId,policyId,enabled:d.enabled,deviceLimit:1,...stamp};
 }else return fail('Thao tác không hợp lệ');
 if(d.action!=='policy')tx.set(db.doc(path),value,{merge:true});
 tx.create(db.collection('staffAttendanceConfigAudit').doc(),{actorId:uid,action:d.action,path,before,after:value,createdAt:FieldValue.serverTimestamp()});
 return {ok:true,path};
 });
});
