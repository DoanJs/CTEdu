import {FEATURES} from '../../config/features';
import {useEffect,useState} from 'react';
import {httpsCallable} from 'firebase/functions';
import {CalendarDays,ChartNoAxesCombined,CalendarPlus,ShieldCheck,Send,Target,ChevronRight,Clock3,FilePen,CheckCircle,Globe} from 'lucide-react';
import {functions} from '../../app/firebase';
import {UserAvatar} from '../../shared/components/UserIdentity';
export type DocumentMeta={createdBy?:string;createdByName?:string;createdAt?:unknown;approvedAt?:unknown;submittedAt?:unknown;publishedVersion?:number|null;latestApprovedVersion?:number;id:string;month:string;status:string;version:number;itemCount:number;planVersion?:number};
type Person={id:string;name:string;avatarUrl?:string|null};
export function useDocumentPeople(childId:string,kind:'plans'|'reports',rows:DocumentMeta[]){
 const key=JSON.stringify(rows.map(r=>r.id).sort());const [result,setResult]=useState<{key:string;people:Person[]}>({key:'',people:[]});const scope=JSON.stringify([childId,kind,key]);
 useEffect(()=>{let live=true;const ids=JSON.parse(key) as string[];const call=httpsCallable<object,{people:Person[]}>(functions,'getDocumentPeople');const batches:Promise<Person[]>[]=[];for(let i=0;i<ids.length;i+=50)batches.push(call({childId,kind,ids:ids.slice(i,i+50)}).then(r=>r.data.people));Promise.all(batches).then(p=>{if(live)setResult({key:scope,people:p.flat()})}).catch(()=>{if(live)setResult({key:scope,people:[]})});return()=>{live=false}},[scope]);
 return new Map((result.key===scope?result.people:[]).map(p=>[p.id,p]));
}
function stamp(v:unknown){if(!v||typeof v!=='object'||!('toDate' in v)||typeof v.toDate!=='function')return 'Chưa có dữ liệu';const d=v.toDate();return d instanceof Date&&!isNaN(d.getTime())?new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'}).format(d):'Chưa có dữ liệu';}
const states={draft:{label:'Bản nháp',icon:FilePen},pending:{label:'Chờ duyệt',icon:Clock3},approved:{label:'Đã duyệt',icon:CheckCircle},revision_required:{label:'Cần chỉnh sửa',icon:FilePen}};
export function DocumentCard({data,kind,childId,childName,childAvatar,person,onOpen}:{data:DocumentMeta;kind:'plans'|'reports';childId:string;childName:string;childAvatar?:string;person?:Person;onOpen:()=>void}){
 const plan=kind==='plans',Icon=plan?CalendarDays:ChartNoAxesCombined,state=states[data.status as keyof typeof states],StatusIcon=state?.icon??FilePen;
 const teacher=person?.name||(data.createdByName&&!data.createdByName.includes('@')&&data.createdByName!==data.createdBy?data.createdByName:'Chưa cập nhật họ tên');
 return <button type="button" className={'hh-doc-card '+(plan?'hh-doc-plan':'hh-doc-report')} onClick={onOpen}>
 {!plan&&<span className="ct-report-spine" aria-hidden="true"><ChartNoAxesCombined size={25}/><b>{data.month.split('-')[1]??'—'}</b></span>}
 <span className="hh-doc-head"><span className="hh-doc-emblem"><Icon size={28}/></span><span className="hh-doc-title"><small>{plan?'KẾ HOẠCH CAN THIỆP':'BÁO CÁO THÁNG'}</small><strong>Tháng {data.month.split('-').reverse().join('/')}</strong><small>V{data.version}{!plan&&data.planVersion?` · KH V${data.planVersion}`:''}</small></span></span>
 <span className="hh-doc-badges"><span className={'hh-doc-status '+data.status}><StatusIcon size={14}/>{state?.label??data.status}</span>{FEATURES.parentPortal&&!!data.publishedVersion&&<span className="hh-doc-status published"><Globe size={14}/> Công bố V{data.publishedVersion}</span>}</span>
 <span className="hh-doc-person"><UserAvatar name={childName} id={childId} avatarUrl={childAvatar}/><span><small>Trẻ</small><strong>{childName}</strong></span></span>
 <span className="hh-doc-person"><UserAvatar name={teacher} id={data.createdBy} avatarUrl={person?.avatarUrl??undefined}/><span><small>{plan?'GV thực hiện':'Giáo viên lập tài liệu'}</small><strong>{teacher}</strong></span></span>
 <span className="hh-doc-times"><span><CalendarPlus size={16}/><small>Ngày tạo</small><b>{stamp(data.createdAt)}</b></span>{data.status==='pending'&&<span><Send size={16}/><small>Gửi duyệt</small><b>{stamp(data.submittedAt)}</b></span>}<span><ShieldCheck size={16}/><small>{data.status==='approved'?'Ngày duyệt':'Duyệt phiên bản hiện tại'}</small><b>{data.status==='approved'?stamp(data.approvedAt):'Chưa duyệt'}</b></span></span>
 <span className="hh-doc-foot"><span><Target size={16}/> {data.itemCount} mục tiêu</span><span>{data.status==='pending'?'Xem hồ sơ':'Xem chi tiết'} <ChevronRight size={16}/></span></span></button>;
}
