import {useEffect} from 'react';
import {useLocation} from 'react-router-dom';
import {record} from './monitor';
export function RouteMonitor(){const {pathname}=useLocation();useEffect(()=>{const start=performance.now();let second=0;const first=requestAnimationFrame(()=>{second=requestAnimationFrame(()=>record('route.commit_to_frame',performance.now()-start));});return()=>{cancelAnimationFrame(first);cancelAnimationFrame(second);};},[pathname]);return null;}
