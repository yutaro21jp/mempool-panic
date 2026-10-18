import pg from 'pg';
import {attachDatabasePool,ipAddress,waitUntil} from '@vercel/functions';
import {PostgresDatabase} from '../server/postgres.js';
import {ScoreApi} from '../server/score-api.js';
import {WosPayments} from '../server/wos.js';
import {ZapRelays} from '../server/relays.js';
import {nodeRelay} from '../server/node-relay.js';
import {vercelHandler} from '../server/vercel-handler.js';

let handle:((request:Request)=>Promise<Response>)|undefined;
function configuredHandler() {
  if(handle)return handle;
  const connectionString=process.env.DATABASE_URL;
  if(!connectionString)return;
  const pool=new pg.Pool({connectionString,max:5,idleTimeoutMillis:10000,connectionTimeoutMillis:5000,
    types:{getTypeParser(oid:number,format?:string){
      if(oid===20)return (value:string)=>{const n=Number(value);if(!Number.isSafeInteger(n))throw new Error('Integer overflow');return n;};
      return pg.types.getTypeParser(oid,format as 'text');
    }},
  });
  pool.on('error',()=>{/* Do not log connection strings or credentials. Requests report availability. */});
  attachDatabasePool(pool);
  const db=new PostgresDatabase(pool);
  const provider=process.env.PAYMENT_MODE==='wos' && process.env.WOS_ADDRESS
    ?new WosPayments(process.env.WOS_ADDRESS,(process.env.ZAP_RELAYS ?? 'wss://relay.damus.io,wss://nos.lol').split(','),new ZapRelays(nodeRelay)):undefined;
  const api=new ScoreApi(db,provider,{origins:(process.env.ALLOWED_ORIGINS ?? '').split(',').filter(Boolean)});
  handle=vercelHandler(api,{cronSecret:process.env.CRON_SECRET,ip:r=>ipAddress(r) ?? 'unknown',
    ...(provider?{schedule:waitUntil,claimSweep:()=>db.claimSweep(Date.now())}:{}),
  });
  return handle;
}
export default {
  async fetch(request:Request) {
    const handler=configuredHandler();
    if(!handler)return Response.json({error:'SCORES_NOT_CONFIGURED'},{status:503,headers:{'Cache-Control':'no-store'}});
    return handler(request);
  },
};
