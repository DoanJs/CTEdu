import {AppIcon} from './AppIcon';
import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react';

export type ConfirmOptions={title:string;message:string;confirmLabel?:string;danger?:boolean};
type Ask=(options:ConfirmOptions)=>Promise<boolean>;
const ConfirmContext=createContext<Ask|null>(null);
export function useConfirm():Ask{const ask=useContext(ConfirmContext);if(!ask)throw new Error('Missing ConfirmProvider');return ask;}
export function ConfirmProvider({children}:{children:ReactNode}){
 const [options,setOptions]=useState<ConfirmOptions|null>(null);
 const pending=useRef<((value:boolean)=>void)|null>(null);
 const dialog=useRef<HTMLDialogElement>(null);
 const previous=useRef<HTMLElement|null>(null);
 function finish(value:boolean){const resolve=pending.current;if(!resolve)return;pending.current=null;dialog.current?.close();setOptions(null);previous.current?.focus();resolve(value);}
 const ask:Ask=(next)=>{if(pending.current)return Promise.resolve(false);previous.current=document.activeElement instanceof HTMLElement?document.activeElement:null;return new Promise(resolve=>{pending.current=resolve;setOptions(next);});};
 useEffect(()=>{if(options&&dialog.current&&!dialog.current.open)dialog.current.showModal();},[options]);
 useEffect(()=>()=>{pending.current?.(false);pending.current=null;},[]);
 return <ConfirmContext.Provider value={ask}>{children}{options&&<dialog ref={dialog} className="hh-confirm" aria-labelledby="hh-confirm-title" aria-describedby="hh-confirm-message" onCancel={e=>{e.preventDefault();e.stopPropagation();finish(false)}} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();finish(false)}}}>
 <header className="hh-confirm-head"><span className={'hh-confirm-icon'+(options.danger?' danger':'')} aria-hidden="true"><AppIcon symbol={options.danger?"!":"?"}/></span><button type="button" className="hh-confirm-close" aria-label="Đóng" onClick={()=>finish(false)}><AppIcon symbol="×"/></button></header>
 <div className="hh-confirm-body"><h2 id="hh-confirm-title">{options.title}</h2><p id="hh-confirm-message">{options.message}</p></div>
 <footer className="hh-confirm-actions"><button type="button" autoFocus onClick={()=>finish(false)}>Quay lại</button><button type="button" className={'hh-confirm-ok'+(options.danger?' danger':'')} onClick={()=>finish(true)}>{options.confirmLabel??'Xác nhận'}</button></footer>
 </dialog>}</ConfirmContext.Provider>;
}
