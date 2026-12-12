type Entry={name:string;ms:number;outcome:string};
const entries:Entry[]=[];
export const enabled=()=>import.meta.env.VITE_DEBUG_PERFORMANCE==='true'||sessionStorageSafe();
function sessionStorageSafe(){try{return localStorage.getItem('ctedu:perf')==='1';}catch{return false;}}
export function record(name:string,ms:number,outcome='ok'){if(!enabled())return;const entry={name,ms:Math.round(ms),outcome};entries.push(entry);if(entries.length>300)entries.shift();console.info('[CTEdu perf]',entry);}
export function span(name:string){const start=performance.now();let done=false;return (outcome='ok')=>{if(!done){done=true;record(name,performance.now()-start,outcome);}};}
export async function timed<T>(name:string,fn:()=>Promise<T>):Promise<T>{const end=span(name);try{const result=await fn();end();return result;}catch(e){end('error');throw e;}}
export function installMonitor(){const api={enable(){try{localStorage.setItem('ctedu:perf','1');}catch{}},disable(){try{localStorage.removeItem('ctedu:perf');}catch{}},clear(){entries.length=0;},report(){return entries.slice();},print(){console.table(entries);}};Object.assign(window,{CTEduPerf:api});record('app.entry',performance.now());}
