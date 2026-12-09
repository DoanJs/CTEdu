import {getFirestore} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import type {Permission} from './permissions';
export async function activeUser(uid:string){const s=await getFirestore().doc(`users/${uid}`).get();const u=s.data();if(!u || u.status!=='active')throw new HttpsError('permission-denied','Inactive account');return u;}
export async function requirePermission(uid:string,permission:Permission,childId?:string){const db=getFirestore();const u=await activeUser(uid);if(u.globalPermissions?.includes(permission))return;
 if(childId){const child=await db.doc(`children/${childId}`).get();if(child.exists){const centerId=child.get('centerId');if(typeof centerId==='string' && (await db.doc(`users/${uid}/centerGrants/${centerId}`).get()).data()?.permissions?.includes(permission))return;
 const grant=(await db.doc(`users/${uid}/childGrants/${childId}`).get()).data();if(grant?.status==='active' && grant.permissions?.includes(permission))return;}}
 throw new HttpsError('permission-denied','Missing permission');}
