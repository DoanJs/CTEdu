import {useEffect,useState} from 'react';
import {httpsCallable} from 'firebase/functions';
import {functions} from '../../app/firebase';
type Person={id:string;name:string;avatarUrl?:string|null};
export function useHistoryPeople(childId:string,kind:'plans'|'reports',id:string,history:'reviews'|'versions',actors:(string|undefined)[]){const key=JSON.stringify([childId,kind,id,history,[...new Set(actors.filter(Boolean))].sort()]);const [state,S]=useState<{key:string;people:Person[]}>({key:'',people:[]});useEffect(()=>{let live=true;if(!actors.some(Boolean))return;void httpsCallable<object,{people:Person[]}>(functions,'getDocumentHistoryPeople')({childId,kind,id,history}).then(r=>{if(live)S({key,people:r.data.people})}).catch(()=>{if(live)S({key,people:[]})});return()=>{live=false}},[key]);return new Map((state.key===key?state.people:[]).map(p=>[p.id,p]));}
