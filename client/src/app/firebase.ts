import {initializeApp} from 'firebase/app';
import {getAuth,connectAuthEmulator} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator} from 'firebase/firestore';
import {getFunctions,connectFunctionsEmulator} from 'firebase/functions';
const env=import.meta.env;
const emulator=env.DEV && env.VITE_USE_EMULATORS==='true';
const projectId=env.VITE_FIREBASE_PROJECT_ID || (emulator?'demo-ctedu':'');
if(projectId === "hhedu-617f0" || projectId === "ctedu-617f0") throw new Error("Không sử dụng Firebase Hải Hà cho CTEdu");
if(!projectId || (!emulator && !env.VITE_FIREBASE_API_KEY)) throw new Error('Thiếu cấu hình Firebase trong client/.env.local');
const app=initializeApp({projectId,apiKey:env.VITE_FIREBASE_API_KEY || 'demo-key',authDomain:env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,messagingSenderId:env.VITE_FIREBASE_MESSAGING_SENDER_ID,appId:env.VITE_FIREBASE_APP_ID || '1:123:web:demo'});
export const auth=getAuth(app), db=getFirestore(app), functions=getFunctions(app,'asia-southeast1');
if(emulator){connectAuthEmulator(auth,'http://127.0.0.1:9099');connectFirestoreEmulator(db,'127.0.0.1',8080);connectFunctionsEmulator(functions,'127.0.0.1',5001);}
