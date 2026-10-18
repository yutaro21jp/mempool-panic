import {timingSafeEqual} from 'node:crypto';
import type {ScoreApi} from './score-api.js';

const json=(error:string,status:number)=>Response.json({error},{status,headers:{'Cache-Control':'no-store'}});
export function routedRequest(request:Request):Request {
  const url=new URL(request.url),path=url.searchParams.get('_route');
  if(path!==null){
    if(!/^[a-zA-Z0-9/-]{0,100}$/.test(path))throw new Error('Invalid route');
    url.pathname=`/api/${path}`;url.searchParams.delete('_route');
    return new Request(url,request);
  }
  return request;
}
export function vercelHandler(api:ScoreApi,options:{
  cronSecret?:string;
  ip?:(request:Request)=>string;
  schedule?:(work:Promise<unknown>)=>void;
  claimSweep?:()=>Promise<boolean>;
}) {
  return async(input:Request):Promise<Response>=>{
    let request:Request;
    try{request=routedRequest(input);}catch{return json('NOT_FOUND',404);}
    const path=new URL(request.url).pathname;
    if(path==='/api/cron/payments') {
      if(request.method!=='GET')return json('METHOD_NOT_ALLOWED',405);
      const expected=options.cronSecret?Buffer.from(`Bearer ${options.cronSecret}`):undefined;
      const actual=Buffer.from(request.headers.get('authorization') ?? '');
      if(!expected || actual.length!==expected.length || !timingSafeEqual(actual,expected))return json('UNAUTHORIZED',401);
      try{await api.sweep();return Response.json({ok:true},{headers:{'Cache-Control':'no-store'}});}
      catch{return json('SERVICE_UNAVAILABLE',503);}
    }
    const response=await api.fetch(request,options.ip?.(request) ?? 'unknown');
    if(response.ok && request.method==='GET' && path==='/api/leaderboard' && options.schedule && options.claimSweep){
      // Visits trigger a bounded, leased reconciliation; daily cron is a fallback.
      options.schedule(options.claimSweep().then(claimed=>claimed?api.sweep():undefined).catch(()=>{}));
    }
    return response;
  };
}
