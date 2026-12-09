import {useEffect,useState} from 'react';
import {collection,onSnapshot,query,where} from 'firebase/firestore';
import {ClipboardCheck,Clock3,CheckCircle} from 'lucide-react';
import {db} from '../../app/firebase';
import {Plans} from '../plans/Plans';
import {Reports} from '../reports/Reports';
import './pending-ctedu.css';
export function PendingWorkspace(props:{childId:string;name:string;childAvatar?:string}){
 const [approved,A]=useState(false);
 const [counts,C]=useState<{plans:number|null;reports:number|null}>({plans:null,reports:null});
 useEffect(()=>{C({plans:null,reports:null});return (()=>{const stops=(['plans','reports'] as const).map(kind=>onSnapshot(query(collection(db,kind),where('childId','==',props.childId)),s=>C(v=>({...v,[kind]:s.docs.filter(d=>d.get('status')==='pending').length})),()=>C(v=>({...v,[kind]:null}))));return()=>stops.forEach(stop=>stop());})();},[props.childId]);
 const count=counts.plans===null||counts.reports===null?null:counts.plans+counts.reports;
 return <section className="ct-pending"><header className="ct-pending-header"><ClipboardCheck size={28}/><div><h2>Chờ duyệt</h2><p>Quản lý hồ sơ chuyên môn của {props.name}</p></div></header><div className="ct-pending-tabs"><button type="button" aria-pressed={!approved} onClick={()=>A(false)}><Clock3 size={18}/> Đang chờ duyệt{count!==null?` (${count})`:''}</button><button type="button" aria-pressed={approved} onClick={()=>A(true)}><CheckCircle size={18}/> Đã duyệt</button></div><section className="ct-pending-section"><Plans {...props} pending approvedOnly={approved}/></section><section className="ct-pending-section ct-pending-reports"><Reports {...props} pending approvedOnly={approved}/></section></section>;
}
