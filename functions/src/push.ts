import {createHash} from 'node:crypto';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {getMessaging} from 'firebase-admin/messaging';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {onDocumentCreated} from 'firebase-functions/v2/firestore';
import {activeUser} from './security/access';
const region='asia-southeast1', db=()=>getFirestore();
const categories=['professional','substitute','media','administration'];
const category=(type:string)=>type.startsWith('staff.')?'administration':type.startsWith('sub.')?'substitute':type==='media'?'media':['assigned','revoked'].includes(type)?'administration':'professional';
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
export const managePushDevice=onCall({region},async r=>{
 if(!r.auth)throw new HttpsError('unauthenticated','Cần đăng nhập');const uid=r.auth.uid;const {action,token,id,label,prefs,previousId}=r.data??{};
 const col=db().collection('pushDevices');
 if(action==='remove'){if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))throw new HttpsError('invalid-argument','Thiết bị không hợp lệ');await db().runTransaction(async t=>{const ref=col.doc(id),s=await t.get(ref);if(s.get('uid')===uid)t.delete(ref);});return {ok:true};}
 await activeUser(uid);
 if(action==='list'){const s=await col.where('uid','==',uid).get();return {devices:s.docs.map(d=>({id:d.id,label:d.get('label'),prefs:d.get('prefs'),updatedAt:d.get('updatedAt')?.toMillis()??0}))};}
 if(action==='register'){if(typeof token!=='string'||token.length<20||token.length>4096)throw new HttpsError('invalid-argument','Token không hợp lệ');const key=hash(token);await db().runTransaction(async t=>{const ref=col.doc(key),old=await t.get(ref);const prior=typeof previousId==='string'&&/^[a-f0-9]{64}$/.test(previousId)&&previousId!==key?col.doc(previousId):null;const prev=prior?await t.get(prior):null;const settings=old.get('uid')===uid?old.get('prefs'):prev?.get('uid')===uid?prev.get('prefs'):undefined;const name=String(label??'Trình duyệt').slice(0,100);if(old.get('uid')!==uid||old.get('invalid')||old.get('label')!==name||!old.exists||Date.now()-(old.get('updatedAt')?.toMillis()??0)>86400000)t.set(ref,{uid,token,label:name,prefs:settings??categories,updatedAt:FieldValue.serverTimestamp()});if(prior&&prev?.get('uid')===uid)t.delete(prior);});return {id:key};}
 if(action==='prefs'){if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id)||!Array.isArray(prefs)||!prefs.every((x:unknown)=>typeof x==='string'&&categories.includes(x)))throw new HttpsError('invalid-argument','Tùy chọn không hợp lệ');await db().runTransaction(async t=>{const ref=col.doc(id),s=await t.get(ref);if(s.get('uid')!==uid)throw new HttpsError('permission-denied','Không có quyền');t.update(ref,{prefs:[...new Set(prefs)],updatedAt:FieldValue.serverTimestamp()});});return {ok:true};}
 throw new HttpsError('invalid-argument','Thao tác không hợp lệ');
});
export const dispatchPushNotification=onDocumentCreated({region,document:'users/{uid}/notifications/{id}',retry:false},async e=>{
 const n=e.data?.data();if(!n||n.readAt)return;const {uid,id}=e.params;const user=await db().doc(`users/${uid}`).get();if(user.get('status')!=='active')return;
 const devices=await db().collection('pushDevices').where('uid','==',uid).get();const cat=category(String(n.type));
 await Promise.all(devices.docs.filter(d=>!d.get('invalid')&&(d.get('prefs')??[]).includes(cat)).map(async d=>{
 const claim=e.data!.ref.collection('pushDeliveries').doc(d.id);try{await claim.create({createdAt:FieldValue.serverTimestamp()});}catch(err){if((err as {code?:number}).code===6)return;throw err;}
 const current=await d.ref.get();if(current.get('invalid')||current.get('uid')!==uid||!(current.get('prefs')??[]).includes(cat))return;
 try{const messageId=await getMessaging().send({token:current.get('token'),data:{title:'CTEdu',body:'Bạn có thông báo mới. Mở CTEdu để xem.',id,uid},webpush:{headers:{TTL:'86400'}}});console.info('Push accepted',id,d.id,messageId);}catch(err){const code=(err as {code?:string}).code;if(code==='messaging/registration-token-not-registered'||code==='messaging/invalid-registration-token'){await db().runTransaction(async t=>{const s=await t.get(d.ref);if(s.get('uid')===uid&&s.get('token')===current.get('token'))t.update(d.ref,{invalid:true});});}else console.error('Push delivery failed',code);}
 }));
});
