import {History,Clock3} from 'lucide-react';
import {UserIdentity} from '../../shared/components/UserIdentity';
import {useHistoryPeople} from './useHistoryPeople';
import {useEffect,useState} from 'react';
import {collection,onSnapshot} from 'firebase/firestore';
import {db} from '../../app/firebase';
type Review={id:string;action:string;version:number;actorId:string;note?:string;createdAt?:{seconds:number}};
const labels:Record<string,string>={submit:"Gửi duyệt",withdraw:"Thu hồi",approve:'Phê duyệt',requestRevision:'Yêu cầu chỉnh sửa',reopen:'Tạo phiên bản mới',publish:'Công bố',unpublish:'Thu hồi công bố'};
export function ReviewHistory({kind,id,childId}:{childId:string;kind:'plans'|'reports';id:string}){const [rows,S]=useState<Review[]>([]),[error,E]=useState('');useEffect(()=>onSnapshot(collection(db,kind,id,'reviews'),s=>S(s.docs.map(d=>({...d.data(),id:d.id} as Review)).sort((a,b)=>(b.createdAt?.seconds??0)-(a.createdAt?.seconds??0))),e=>E(e.message)),[kind,id]);const people=useHistoryPeople(childId,kind,id,"reviews",rows.map(r=>r.actorId));return <details className="dd-history"><summary><History size={16}/> Lịch sử kiểm duyệt ({rows.length})</summary>{error&&<p role="alert">{error}</p>}{rows.map(r=><div className="dd-history-row" key={r.id}><UserIdentity name={people.get(r.actorId)?.name} id={r.actorId} avatarUrl={people.get(r.actorId)?.avatarUrl??undefined} detail={`${labels[r.action]??'Hoạt động kiểm duyệt'} · V${r.version}`}/><small><Clock3 size={13}/> {r.createdAt?new Date(r.createdAt.seconds*1000).toLocaleString('vi-VN'):''}</small>{r.note&&<p>{r.note}</p>}</div>)}</details>}
