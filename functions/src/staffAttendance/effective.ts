import {DocumentData,QueryDocumentSnapshot} from 'firebase-admin/firestore';
export function effectiveEvents(raw:QueryDocumentSnapshot[], corrections:QueryDocumentSnapshot[]){
 const m=new Map<string,DocumentData>(raw.map(x=>[x.id,{...x.data(),id:x.id}]));
 for(const c of corrections){const v=c.data();if(v.mode==='cancel')m.delete(c.id);else if(v.mode==='manual')m.set(c.id,{...v.event,id:c.id,manual:true});}
 return [...m.values()] as (DocumentData & {id:string})[];
}
