import {defineSecret} from 'firebase-functions/params';
import {v2 as cloudinary} from 'cloudinary';
import {randomUUID} from 'node:crypto';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {defaultRoles} from './security/permissions';
import {requirePermission} from './security/access';
const adminPermissions=defaultRoles.admin.filter(p=>p!=='roles.manage');
const region='asia-southeast1';
function nameOf(v:unknown){if(typeof v!=='string'||!v.trim()||v.trim().length>120||v.includes('@'))throw new HttpsError('invalid-argument','Họ tên không hợp lệ');return v.trim();}
const mediaConfig=defineSecret('MEDIA_CONFIG');
async function uploadAvatar(value:unknown,uid:string):Promise<Record<string,unknown>>{
 if(value===undefined||value===null)return {};
 if(typeof value!=='string'||value.length>750000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value))throw new HttpsError('invalid-argument','Ảnh đại diện không hợp lệ');
 const c=JSON.parse(mediaConfig.value());cloudinary.config({cloud_name:c.cloudName,api_key:c.cloudApiKey,api_secret:c.cloudApiSecret,secure:true});
 const key=`CTEdu/account-avatars/${uid}/${randomUUID()}`;const image=await cloudinary.uploader.upload(value,{public_id:key,...(c.cloudFolderMode==='fixed'?{}:{asset_folder:`CTEdu/account-avatars/${uid}`}),type:'authenticated',resource_type:'image',overwrite:false});
 if(image.format!=='jpg'||image.width>512||image.height>512){await cloudinary.uploader.destroy(key,{type:'authenticated',resource_type:'image'});throw new HttpsError('invalid-argument','Ảnh đại diện không hợp lệ');}
 return {avatarKey:key,avatarUrl:cloudinary.url(key,{type:'authenticated',resource_type:'image',sign_url:true,secure:true,version:image.version,format:'jpg'})};
}
export const manageAccount=onCall({region,secrets:[mediaConfig],timeoutSeconds:120},async r=>{
 if(!r.auth)throw new HttpsError('unauthenticated','Cần đăng nhập');
 const actor=r.auth.uid,d=r.data??{},db=getFirestore();await requirePermission(actor,'users.manage');
 const adminRef=db.doc(`users/${actor}`);
 if(d.action==='create'){
  const fullName=nameOf(d.fullName),email=typeof d.email==='string'?d.email.trim().toLowerCase():'',password=d.password,role=d.role;
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||typeof password!=='string'||password.length<8||password.length>128||!['teacher','parent','admin'].includes(role))throw new HttpsError('invalid-argument','Email, mật khẩu hoặc vai trò không hợp lệ');
  if(role==='admin')await requirePermission(actor,'roles.manage');
  let account;try{account=await getAuth().createUser({email,password,displayName:fullName});}catch(e){if((e as {code?:string}).code==='auth/email-already-exists')throw new HttpsError('already-exists','Email đã tồn tại');throw new HttpsError('invalid-argument','Không tạo được tài khoản xác thực');}
  try{const avatar=await uploadAvatar(d.avatar,account.uid);await db.runTransaction(async t=>{const a=await t.get(adminRef);if(a.get('status')!=='active'||!a.get('globalPermissions')?.includes('users.manage'))throw new HttpsError('permission-denied','Không có quyền');if(role==='admin'&&!a.get('globalPermissions')?.includes('roles.manage'))throw new HttpsError('permission-denied','Chỉ Super Admin được tạo Admin');t.create(db.doc(`users/${account.uid}`),{fullName,displayName:fullName,email,...avatar,roleIds:[role],globalPermissions:role==='admin'?adminPermissions:[],status:'active',createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});t.create(db.collection('auditLogs').doc(),{action:'users.create',userId:account.uid,actorId:actor,after:{role,status:'active'},createdAt:FieldValue.serverTimestamp()});});}catch(e){try{await getAuth().deleteUser(account.uid);}catch{console.error('Account provisioning cleanup failed',account.uid);}throw e;}
  return {uid:account.uid};
 }
 if(!['edit','status','adminAccess'].includes(d.action)||typeof d.uid!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(d.uid))throw new HttpsError('invalid-argument','Yêu cầu không hợp lệ');
 const ref=db.doc(`users/${d.uid}`);
 if(d.action==='edit'){const target=await ref.get();const a=await adminRef.get();if(d.uid!==actor&&(target.get('roleIds')?.includes('admin')||target.get('globalPermissions')?.length)&&(!a.get('globalPermissions')?.includes('roles.manage')||target.get('globalPermissions')?.includes('roles.manage')))throw new HttpsError('permission-denied','Không được sửa tài khoản quản trị này');nameOf(d.fullName);if(!(await ref.get()).exists)throw new HttpsError('not-found','Không tìm thấy tài khoản');}
 const avatar=d.action==='edit'?await uploadAvatar(d.avatar,d.uid):{};
 await db.runTransaction(async t=>{const a=await t.get(adminRef),u=await t.get(ref);if(a.get('status')!=='active'||!a.get('globalPermissions')?.includes('users.manage'))throw new HttpsError('permission-denied','Không có quyền');if(!u.exists)throw new HttpsError('not-found','Không tìm thấy tài khoản');
 const superActor=a.get('globalPermissions')?.includes('roles.manage')===true;
 const superTarget=u.get('globalPermissions')?.includes('roles.manage')===true;
 const privileged=u.get('roleIds')?.includes('admin')||u.get('globalPermissions')?.length;
 if(d.uid!==actor&&privileged&&(!superActor||superTarget))throw new HttpsError('permission-denied','Không được quản lý tài khoản quản trị này');
 let change:Record<string,unknown>;
 if(d.action==='edit'){const fullName=nameOf(d.fullName);change={fullName,displayName:fullName,...avatar};}
 else if(d.action==='adminAccess'){if(!superActor||superTarget||d.uid===actor||!u.get('roleIds')?.includes('admin')||typeof d.enabled!=='boolean')throw new HttpsError('permission-denied','Không được thay đổi quyền quản trị');change={globalPermissions:d.enabled?adminPermissions:[],status:d.enabled?'active':'inactive'};}
 else{if(d.uid===actor||privileged)throw new HttpsError('permission-denied','Không khóa tài khoản quản trị');if(!['active','inactive'].includes(d.status))throw new HttpsError('invalid-argument','Trạng thái không hợp lệ');change={status:d.status};}
 t.update(ref,{...change,...(d.action==='edit'&&d.avatar===null?{avatarUrl:FieldValue.delete(),avatarKey:FieldValue.delete()}:{}),updatedAt:FieldValue.serverTimestamp(),updatedBy:actor});t.create(db.collection('auditLogs').doc(),{action:`users.${d.action}`,userId:d.uid,actorId:actor,before:d.action==='edit'?{fullName:u.get('fullName')??u.get('displayName')??''}:d.action==='adminAccess'?{status:u.get('status')??'',role:u.get('globalPermissions')?.includes('users.manage')?'admin':'admin_revoked'}:{status:u.get('status')??''},after:d.action==='edit'?{fullName:change.fullName,avatarChanged:d.avatar!==undefined}:d.action==='adminAccess'?{status:change.status,role:d.enabled?'admin':'admin_revoked'}:change,createdAt:FieldValue.serverTimestamp()});});return {ok:true};
});
