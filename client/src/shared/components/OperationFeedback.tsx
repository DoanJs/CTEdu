import {useEffect,useRef,useSyncExternalStore} from 'react';
import {createPortal} from 'react-dom';
import {LoaderCircle, CircleCheck, CircleX, TriangleAlert, Info, X} from 'lucide-react';
import './operation-feedback.css';
type Tone='success'|'error'|'warning'|'info';
type Toast={id:number; tone:Tone; message:string};
let seq=0; let state:{pending:{id:number;message:string}[];toasts:Toast[]}={pending:[],toasts:[]};
const listeners=new Set<()=>void>();
function update(next:typeof state){state=next;listeners.forEach(fn=>fn());}
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn);};}
function dismiss(id:number){update({...state,toasts:state.toasts.filter(t=>t.id!==id)});}
export function toast(tone:Tone,message:string){const id=++seq;update({...state,toasts:[...state.toasts.slice(-3),{id,tone,message}]});window.setTimeout(()=>dismiss(id),tone==='error'?9000:4500);}
export function beginOperation(message='Đang xử lý dữ liệu...'){const id=++seq;update({...state,pending:[...state.pending,{id,message}]});let ended=false;return ()=>{if(ended)return;ended=true;update({...state,pending:state.pending.filter(p=>p.id!==id)});};}
export function operationError(e:unknown){toast('error',e instanceof Error?e.message:'Không thể thực hiện. Vui lòng thử lại.');}
export function OperationFeedback(){const {pending,toasts}=useSyncExternalStore(subscribe,()=>state);const dialog=useRef<HTMLDialogElement>(null);const host=useRef<HTMLDivElement>(null);const busy=pending.length>0;
useEffect(()=>{const d=dialog.current;if(!d)return;if(busy&&!d.open)d.showModal();else if(!busy&&d.open)d.close();return ()=>{if(d.open)d.close();};},[busy]);
useEffect(()=>{const el=host.current;if(!el)return;if(typeof el.showPopover==='function'){if(el.matches(':popover-open'))el.hidePopover();if(toasts.length)el.showPopover();}},[toasts,busy]);
return createPortal(<><dialog ref={dialog} className="hh-operation-dialog" aria-label="Đang xử lý" onCancel={e=>e.preventDefault()}><div className="hh-operation-content" role="status"><LoaderCircle className="hh-operation-spinner" size={48}/><strong>{pending[pending.length-1]?.message||'Đang xử lý dữ liệu...'}</strong><span>Vui lòng chờ trong giây lát</span><small>CTEdu · Cô Trinh</small></div></dialog><div ref={host} popover="manual" className="hh-toast-host" aria-live="polite">{toasts.map(t=>{const Icon={success:CircleCheck,error:CircleX,warning:TriangleAlert,info:Info}[t.tone];return <div key={t.id} className={'hh-toast hh-toast-'+t.tone} role={t.tone==='error'?'alert':'status'}><Icon size={23}/><span>{t.message}</span><button type="button" aria-label="Đóng thông báo" onClick={()=>dismiss(t.id)}><X size={17}/></button></div>})}</div></>,document.body);}
