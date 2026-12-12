import {performance} from 'node:perf_hooks';
export async function measure<T>(stage:string,fn:()=>Promise<T>):Promise<T>{if(process.env.CTEDU_PERF!=='true')return fn();const start=performance.now();let outcome='ok';try{return await fn();}catch(e){outcome='error';throw e;}finally{console.info(JSON.stringify({kind:'ctedu-performance',stage,ms:Math.round(performance.now()-start),outcome}));}}
