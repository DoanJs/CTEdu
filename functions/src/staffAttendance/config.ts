import {defineSecret} from 'firebase-functions/params';
import {HttpsError} from 'firebase-functions/v2/https';
import {GoogleAuth} from 'google-auth-library';
import {S3Client} from '@aws-sdk/client-s3';
export const aiUrl=defineSecret('FACE_AI_URL'), media=defineSecret('MEDIA_CONFIG');
export const rpID='canthiepsomcotrinh.vercel.app', origin=`https://${rpID}`;
export const base={region:'asia-southeast1',timeoutSeconds:90};
export function fail(message:string):never {throw new HttpsError('failed-precondition',message)}
export function id(v:unknown):string {if(typeof v!=='string'||!/^[\w-]{1,128}$/.test(v))return fail('Mã không hợp lệ');return v;}
export function jpeg(v:unknown):Buffer {if(typeof v!=='string'||v.length>2000100||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(v))return fail('Ảnh JPEG không hợp lệ');const b=Buffer.from(v.split(',')[1],'base64');if(b.length<5000||b.length>1500000||b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217)return fail('Ảnh JPEG không hợp lệ');return b;}
let cachedStorage:{bucket:string;s3:S3Client}|undefined;
export function storage(){if(cachedStorage)return cachedStorage;const c=JSON.parse(media.value());return cachedStorage={bucket:c.r2Bucket as string,s3:new S3Client({region:'auto',endpoint:`https://${c.r2AccountId}.r2.cloudflarestorage.com`,credentials:{accessKeyId:c.r2AccessKeyId,secretAccessKey:c.r2SecretAccessKey},requestChecksumCalculation:'WHEN_REQUIRED',responseChecksumValidation:'WHEN_REQUIRED'})};}
const googleAuth=new GoogleAuth();
let aiClient:ReturnType<GoogleAuth['getIdTokenClient']>|undefined;
export async function ai(path:'/enroll'|'/verify',data:object):Promise<any>{const url=aiUrl.value().replace(/\/$/,'');if(url!=='https://ctedu-face-ai-sqjbpdrjva-as.a.run.app')return fail('URL Face AI không đúng cấu hình');try{const pending=aiClient??(aiClient=googleAuth.getIdTokenClient(url));const client=await pending.catch(e=>{if(aiClient===pending)aiClient=undefined;throw e;});return (await client.request({url:url+path,method:'POST',data,timeout:30000,retry:false})).data;}catch(e:any){if(e?.response?.status===422)return fail('Ảnh cần rõ nét và có đúng một khuôn mặt');throw new HttpsError('unavailable','Không kết nối được Face AI. Kiểm tra IAM và dịch vụ.');}}
