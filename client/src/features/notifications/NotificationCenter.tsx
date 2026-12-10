import './notification-ctedu.css';
import {FEATURES} from '../../config/features';
import {PushSettings} from '../push/PushSettings';
import {syncBadge} from '../push/push';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Bell,CheckCheck,ClipboardCheck,FilePen,ArrowLeftRight,Images,UserRoundPlus,CheckCircle2,X,ChevronRight,Inbox,LoaderCircle,AlertCircle,History} from 'lucide-react';
import {collection,onSnapshot,query,where,orderBy,limit,type Timestamp} from 'firebase/firestore';
import {httpsCallable} from 'firebase/functions';
import {db,functions} from '../../app/firebase';
import {useAuth} from '../auth/AuthProvider';
export type NotificationTarget={kind:string;childId:string;entityId:string};
type Notice={id:string;type:string;title:string;createdAt?:Timestamp;readAt?:Timestamp|null};
function style(type:string){if(type.startsWith('sub.'))return {Icon:ArrowLeftRight,tone:'purple',label:'Dạy thay'};if(type==='media')return {Icon:Images,tone:'teal',label:'Tư liệu'};if(type==='assigned'||type==='revoked')return {Icon:UserRoundPlus,tone:'blue',label:'Quản trị'};if(type==='revision'||type==='withdrawn')return {Icon:FilePen,tone:'rose',label:'Chuyên môn'};if(type==='approved'||type==='published')return {Icon:CheckCircle2,tone:'green',label:'Chuyên môn'};return {Icon:ClipboardCheck,tone:'amber',label:'Chuyên môn'};}
export function NotificationCenter({onOpen}:{onOpen:(target:NotificationTarget)=>void}){
 const {user}=useAuth(),uid=user?.uid;const [open,O]=useState(false),[filter,F]=useState(false),[rows,R]=useState<Notice[]>([]),[unread,U]=useState(0),[countLimit,L]=useState(30),[busy,B]=useState(false),[error,E]=useState(''),[loading,S]=useState(true);const [settings,SS]=useState(false);const dialog=useRef<HTMLDialogElement>(null);
 const [banners,SB]=useState<Notice[]>([]);
 useEffect(()=>{
  SB([]); if(!uid)return;
  let initialized=false; const seen=new Set<string>(); let watermark=0;
  return onSnapshot(query(collection(db,'users',uid,'notifications'),orderBy('createdAt','desc'),limit(50)),{includeMetadataChanges:true},snap=>{
   if(snap.metadata.fromCache)return;
   const notices=snap.docs.map(d=>({...d.data(),id:d.id} as Notice));
   if(!initialized){initialized=true;for(const n of notices){seen.add(n.id);watermark=Math.max(watermark,n.createdAt?.toMillis()??0);}return;}
   const fresh=notices.filter(n=>!seen.has(n.id)&&!n.readAt&&(n.createdAt?.toMillis()??0)>=watermark);
   for(const n of notices){seen.add(n.id);watermark=Math.max(watermark,n.createdAt?.toMillis()??0);}
   const read=new Set(notices.filter(n=>n.readAt).map(n=>n.id));
   SB(old=>{const next=[...(document.visibilityState==='visible'?fresh:[]),...old.filter(n=>!read.has(n.id))].slice(0,3);return next.length===old.length&&next.every((n,i)=>n.id===old[i].id)?old:next;});
  },()=>E('Không thể đồng bộ thông báo mới.'));
 },[uid]);
 useEffect(()=>{if(!banners.length)return;const timer=window.setTimeout(()=>SB(old=>old.slice(0,-1)),8000);return()=>window.clearTimeout(timer)},[banners]);
 useEffect(()=>{U(0);if(!uid)return;return onSnapshot(query(collection(db,'users',uid,'notifications'),where('readAt','==',null),limit(100)),{includeMetadataChanges:true},s=>{U(s.size);if(!s.metadata.fromCache)syncBadge(s.size)},()=>E('Không thể cập nhật số thông báo.'));},[uid]);
 useEffect(()=>()=>syncBadge(0),[uid]);
 useEffect(()=>{R([]);if(!uid||!open)return;S(true);const col=collection(db,'users',uid,'notifications');const q=filter?query(col,where('readAt','==',null),orderBy('createdAt','desc'),limit(countLimit)):query(col,orderBy('createdAt','desc'),limit(countLimit));return onSnapshot(q,s=>{R(s.docs.map(d=>({...d.data(),id:d.id} as Notice)).sort((a,b)=>(b.createdAt?.toMillis()??0)-(a.createdAt?.toMillis()??0)));S(false);},()=>{E('Không thể tải thông báo.');S(false);});},[uid,open,filter,countLimit]);
 useEffect(()=>{if(open&&!dialog.current?.open)dialog.current?.showModal();},[open]);
 useEffect(()=>{if(!uid)return;const q=new URLSearchParams(location.search);const id=q.get("notice");if(!id)return;history.replaceState(null,"",location.pathname);if(q.get("recipient")!==uid)return;O(true);void select({id,type:"",title:""});},[uid]);
 function close(){SS(false);dialog.current?.close();O(false);E('');}
 async function mark(id?:string){await httpsCallable(functions,'readNotifications')(id?{id}:{all:true});}
 async function select(n:Notice){SB(old=>old.filter(x=>x.id!==n.id));B(true);E('');try{await mark(n.id);const r=await httpsCallable<{id:string},NotificationTarget>(functions,'resolveNotification')({id:n.id});if(r.data.kind==='media'&&!FEATURES.media){E('Tính năng Tư liệu hiện đang tạm ẩn.');return;}onOpen(r.data);close();}catch(e){E(e instanceof Error?e.message:'Nội dung không còn khả dụng.');O(true);}finally{B(false);}}
 return <>{!open&&banners.length>0&&createPortal(<aside className="ct-notice-stack" aria-live="polite" aria-label="Thông báo mới">{banners.map(n=>{const {Icon,tone,label}=style(n.type);return <article key={n.id} className="ct-notice-banner"><span className={`hh-notify-icon ${tone}`}><Icon size={22}/></span><div className="ct-notice-body"><small>CTEdu · {label}</small><strong>{n.title}</strong><button type="button" disabled={busy} onClick={()=>void select(n)}>Xem chi tiết <ChevronRight size={14}/></button></div><button type="button" className="ct-notice-close" aria-label="Đóng thông báo" onClick={()=>SB(old=>old.filter(x=>x.id!==n.id))}><X size={18}/></button></article>})}</aside>,document.body)}<button type="button" className="hh-notify-bell" style={{overflow:'visible'}} aria-label={`Thông báo, ${unread} chưa đọc`} onClick={()=>{E('');O(true)}}><Bell size={23}/>{unread>0&&<span className="hh-notify-count" style={{display:'inline-flex',alignItems:'center',justifyContent:'center',position:'absolute',top:0,right:0,zIndex:2,minWidth:19,height:19,padding:'0 3px',border:'2px solid white',borderRadius:20,background:'#ed2867',color:'#fff',fontSize:10,lineHeight:1,fontWeight:700,pointerEvents:'none'}}>{unread>=100?'99+':unread}</span>}</button>{open&&createPortal(<dialog ref={dialog} className="hh-notify-dialog" onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===dialog.current)close()}}><section className="hh-notify-panel"><header className="hh-notify-head"><div className="hh-notify-title"><Bell size={23}/><div><h2>Thông báo</h2><small>{unread>=100?'99+':unread} chưa đọc</small></div></div><button aria-label="Đóng" onClick={close}><X size={20}/></button></header>{FEATURES.pushNotifications&&<button type="button" onClick={()=>SS(x=>!x)}>{settings?"Quay lại thông báo":"Cài đặt thông báo thiết bị"}</button>}{FEATURES.pushNotifications&&settings?<PushSettings/>:<><div className="hh-notify-tools"><div className="hh-notify-tabs"><button className={!filter?'active':''} onClick={()=>{F(false);L(30)}}><History size={15}/> Tất cả</button><button className={filter?'active':''} onClick={()=>{F(true);L(30)}}>Chưa đọc</button></div><button disabled={busy||!unread} onClick={async()=>{B(true);E('');try{await mark()}catch{E('Không thể đánh dấu đã đọc.')}finally{B(false)}}}><CheckCheck size={17}/> Đọc tất cả</button></div>{error&&<p className="hh-notify-error" role="alert"><AlertCircle size={17}/>{error}</p>}<div className="hh-notify-list">{loading?<p className="hh-notify-empty"><LoaderCircle className="hh-spin"/>Đang tải...</p>:!rows.length?<p className="hh-notify-empty"><Inbox size={34}/>Không có thông báo {filter?'chưa đọc':''}</p>:rows.map(n=>{const {Icon,tone,label}=style(n.type);return <button disabled={busy} key={n.id} className={`hh-notify-row ${n.readAt?'':'unread'}`} onClick={()=>void select(n)}><span className={`hh-notify-icon ${tone}`}><Icon size={23}/></span><span className="hh-notify-copy"><strong>{n.title}</strong><small>{label} · {n.createdAt?.toDate().toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})??'—'}</small></span>{!n.readAt&&<span className="hh-notify-dot"/>}<ChevronRight size={16}/></button>})}{rows.length>=countLimit&&<button className="hh-notify-more" onClick={()=>L(x=>x+30)}>Xem thêm</button>}</div></>}</section></dialog>,document.body)}</>;
}
