import {span} from '../../shared/performance/monitor';
import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import {onAuthStateChanged,type User} from 'firebase/auth';
import {doc,onSnapshot} from 'firebase/firestore';
import {auth,db} from '../../app/firebase';
export interface Profile {displayName:string; fullName?:string; status:'active'|'inactive'; globalPermissions:string[]; roleIds?:string[];}
type Session={user:User|null;profile:Profile|null;loading:boolean;error:string|null};
const Context=createContext<Session>({user:null,profile:null,loading:true,error:null});
export function AuthProvider({children}:{children:ReactNode}){
 const [session,setSession]=useState<Session>({user:null,profile:null,loading:true,error:null});
 useEffect(()=>{const authEnd=span('auth.initial');let stop=()=>{};const unsubscribe=onAuthStateChanged(auth,user=>{authEnd();stop();const profileEnd=span('auth.profile');setSession({user,profile:null,loading:!!user,error:null});if(user)stop=onSnapshot(doc(db,'users',user.uid),snap=>{profileEnd(snap.metadata.fromCache?'cache':'server');const p=snap.data() as Profile|undefined;setSession({user,profile:p?.status==='active'?p:null,loading:false,error:p?.status==='active'?null:'Tài khoản chưa được cấp quyền hoặc đã bị khóa'});},()=>{profileEnd('error');setSession({user,profile:null,loading:false,error:'Không đọc được hồ sơ tài khoản'});});});return()=>{unsubscribe();stop();};},[]);
 return <Context.Provider value={session}>{children}</Context.Provider>;
}
export const useAuth=()=>useContext(Context);
