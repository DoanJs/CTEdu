import {useEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {X,ChevronDown,ChevronUp, type LucideIcon} from 'lucide-react';
import {domainArt, domainArtUrl, resolveDomainArt} from './domainArt';
import './domain-icons.css';
import './bank-modal.css';
export function BankModal({children,onClose,busy}:{children:ReactNode;onClose:()=>void;busy:boolean}){const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{const d=ref.current;if(d&&!d.open)d.showModal();return()=>{if(d?.open)d.close();};},[]);return createPortal(<dialog ref={ref} className="hh-bank-modal" aria-label="Ngân hàng mục tiêu" onCancel={e=>{e.preventDefault();if(!busy)onClose();}}>{children}</dialog>,document.body);}
export function BankHeader({icon:Icon,title,subtitle,onClose,busy}:{icon:LucideIcon;title:string;subtitle:string;onClose:()=>void;busy:boolean}){return <header className="hh-bank-header"><span className="hh-bank-heading-icon"><Icon size={24}/></span><div><h2>{title}</h2><small>{subtitle}</small></div><button type="button" disabled={busy} aria-label="Đóng" onClick={onClose}><X size={20}/></button></header>;}
export function BankFooter({children}:{children:ReactNode}){return <footer className="hh-bank-footer">{children}</footer>;}
export function FieldIconPicker({value,name,onChange,fieldId}:{value:string;name:string;onChange:(s:string)=>void;fieldId?:string}){
 const current = resolveDomainArt(value, fieldId);
 const [expanded,setExpanded] = useState(false);
 const initialCount = 9;
 const choices = domainArt.map(([id,label],index)=>({id,label,index})).filter(({id,index})=>expanded || index<initialCount || id===current);

 return <div className="hh-bank-picker ct-art-picker"><strong>Hình minh họa lĩnh vực</strong><small>Chọn hình từ thư viện CTEdu</small><div className="ct-art-choices" id="ct-art-library">{choices.map(({id,label,index})=><button type="button" key={id} aria-pressed={current===id} onClick={()=>onChange(`ct-art-${index+1}`)}><img src={domainArtUrl(id)} alt="" loading="lazy" width={384} height={384}/><span>{label}</span></button>)}</div><button type="button" className="ct-art-toggle" aria-expanded={expanded} aria-controls="ct-art-library" onClick={()=>setExpanded(v=>!v)}>{expanded?<ChevronUp size={18}/>:<ChevronDown size={18}/>} {expanded?"Ẩn bớt hình":"Thêm hình ("+(domainArt.length-choices.length)+")"}</button><div className="hh-bank-preview"><img src={domainArtUrl(current)} alt=""/><b>{name||'Tên lĩnh vực'}</b><small>Xem trước hình minh họa</small></div></div>;
}
