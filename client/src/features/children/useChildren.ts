import {record} from '../../shared/performance/monitor';
import {useEffect,useState} from 'react';
import {collection,doc,onSnapshot} from 'firebase/firestore';
import {db} from '../../app/firebase';
import {useAuth} from '../auth/AuthProvider';
export type Service={version:number;mode:string;billingMode:string;dailyMinutes:number;fee:number;boardingFee:number;effectiveFrom:string;reason?:string};
export type Child={id:string;name:string;birthDate:string;status:'active'|'paused'|'ended';centerId:string;avatarUrl?:string;latestService?:Service};
type Result={scope:string;rows:Child[];loading:boolean;error:string};
type Entry={stop:()=>void;ready:boolean;failed:boolean;row?:Child};
export function useChildren(enabled=true){
 const {user,profile}=useAuth();
 const uid=user?.uid;
 const global=!!profile?.globalPermissions?.includes('children.read');
 const scope=enabled&&uid&&profile?.status==='active'?`${uid}:${global?'global':'scoped'}`:'';
 const [result,setResult]=useState<Result>({scope:'',rows:[],loading:true,error:''});
 useEffect(()=>{
  let alive=true;
  const started=performance.now();
  const log=(stage:string,extra:Record<string,unknown>={})=>{if(['children snapshot','grants server snapshot','first child ready','all children settled','initial snapshot slow','query error'].includes(stage))record('children.'+stage,performance.now()-started,stage==='query error'?'error':extra.fromCache===true?'cache':'ok');if(stage==='query error')console.warn('[CTEdu children]',stage,{ms:Math.round(performance.now()-started),mode:global?'global':'scoped',...extra});else if(import.meta.env.VITE_DEBUG_CHILDREN==='true')console.info('[CTEdu children]',stage,{ms:Math.round(performance.now()-started),mode:global?'global':'scoped',...extra});};
  const publish=(rows:Child[],loading:boolean,error='')=>{if(alive)setResult({scope,rows,loading,error});};
  publish([],!!scope);
  if(!uid||!scope)return;
  let settled=false;
  const timer=setTimeout(()=>{if(alive&&!settled)log('initial snapshot slow');},8000);
  const finish=()=>{settled=true;clearTimeout(timer);};
  const fail=(e:{code?:string})=>{log('query error',{code:e.code});finish();publish([],false,'Không thể đọc danh sách trẻ. Vui lòng kiểm tra kết nối và tải lại trang.');};
  if(global){
   const stop=onSnapshot(collection(db,'children'),s=>{if(!alive)return;log('children snapshot',{count:s.size,fromCache:s.metadata.fromCache});finish();publish(s.docs.map(d=>({...d.data(),id:d.id} as Child)),false);},fail);
   return ()=>{alive=false;clearTimeout(timer);stop();};
  }
  const entries=new Map<string,Entry>();
  let firstChild=false,grantsReady=false;
  const sync=()=>{
   if(!alive)return;
   const values=Array.from(entries.values());
   const rows=values.flatMap(e=>e.row?[e.row]:[]);
   const pending=values.filter(e=>!e.ready).length;
   const failed=values.filter(e=>e.failed).length;
   if(rows.length&&!firstChild){firstChild=true;log('first child ready');}
   if(grantsReady&&!pending&&!settled){log('all children settled',{count:rows.length,failed});finish();}
   // Existing screens already render rows while loading; keep loading true
   // until all initial reads settle to avoid false empty/deep-link states.
   publish(rows,!grantsReady||pending>0,failed?'Một số hồ sơ trẻ chưa tải được. Vui lòng kiểm tra kết nối và tải lại trang.':'');
  };
  const clear=()=>{for(const e of entries.values())e.stop();entries.clear();};
  const stop=onSnapshot(collection(db,'users',uid,'childGrants'),{includeMetadataChanges:true},s=>{
   if(!alive)return;
   // Never authorize access using a cached grant snapshot alone.
   if(s.metadata.fromCache){log('grants cache ignored');return;}
   const ids=new Set(s.docs.filter(d=>d.get('status')==='active'&&d.get('permissions')?.includes('children.read')).map(d=>d.id));
   log('grants server snapshot',{count:ids.size});
   grantsReady=true;
   for(const [id,e] of entries){if(!ids.has(id)){entries.delete(id);e.stop();}}
   for(const id of ids){
    if(entries.has(id))continue;
    const entry:Entry={stop:()=>{},ready:false,failed:false};
    entries.set(id,entry);
    const childStarted=performance.now();
    entry.stop=onSnapshot(doc(db,'children',id),{includeMetadataChanges:true},d=>{
     if(!alive||entries.get(id)!==entry)return;
     if(d.metadata.fromCache)return;
     if(!entry.ready)log('child server snapshot',{queryMs:Math.round(performance.now()-childStarted),exists:d.exists()});
     entry.ready=true;entry.failed=false;entry.row=d.exists()?({...d.data(),id:d.id} as Child):undefined;sync();
    },e=>{
     if(!alive||entries.get(id)!==entry)return;
     log('child query error',{code:e.code,queryMs:Math.round(performance.now()-childStarted)});
     entry.ready=true;entry.failed=true;entry.row=undefined;sync();
    });
   }
   sync();
  },e=>{clear();fail(e);});
  return ()=>{alive=false;clearTimeout(timer);stop();clear();};
 },[uid,scope,global]);
 // Prevent a previous account's rows from appearing before effect cleanup.
 return result.scope===scope?{rows:result.rows,loading:result.loading,error:result.error}:{rows:[],loading:!!scope,error:''};
}
