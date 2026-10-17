import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { LocalDatabase } from './sqlite';
import { Store } from '../server/db';
import { ScoreApi } from '../server/score-api';
import { MockPayments } from '../server/payments';
import { WosPayments } from '../server/wos';
import { ZapRelays } from '../server/relays';
import { nodeRelay } from '../server/node-relay';

export async function createLocalScoreApi(lightning=false) {
  const db = new LocalDatabase(lightning?'.local/lightning.sqlite':'.local/arcade.sqlite');
  await db.migrate(fileURLToPath(new URL('../migrations',import.meta.url)));
  const provider=lightning
    ?new WosPayments('yutaro@walletofsatoshi.com',['wss://relay.damus.io','wss://nos.lol'],new ZapRelays(nodeRelay))
    :new MockPayments(new Store(db));
  return new ScoreApi(db,provider,{allowMockSettlement:!lightning,local:true});
}
export function localScores(lightning=false): Plugin {
  return {
    name:'local-arcade-scores',
    async configureServer(server) {
      const api=await createLocalScoreApi(lightning);
      if(lightning)server.config.logger.info('Lightning mode: REAL 21 SATS invoices. Leaderboard is local to this computer.');
      const sweep=setInterval(()=>void api.sweep().catch(()=>{}),120000);sweep.unref();
      server.httpServer?.once('close',()=>clearInterval(sweep));
      server.middlewares.use(async (req,res,next)=>{
        if (!req.url?.startsWith('/api/')) { next(); return; }
        try {
          const chunks: Buffer[]=[]; let bytes=0;
          for await (const chunk of req) { const buffer = Buffer.from(chunk); bytes+=buffer.length; if (bytes>750000) { res.statusCode=413;res.end();return; } chunks.push(buffer); }
          const headers = new Headers();
          for (const [name,value] of Object.entries(req.headers)) if (value!==undefined) headers.set(name,Array.isArray(value)?value.join(','):value);
          const method = req.method ?? 'GET';
          const request = new Request(`http://${req.headers.host ?? 'localhost'}${req.url}`,{method,headers,...(!['GET','HEAD'].includes(method)?{body:Buffer.concat(chunks).toString()}: {})});
          const response = await api.fetch(request,req.socket.remoteAddress ?? 'local');
          res.statusCode=response.status;response.headers.forEach((value,name)=>res.setHeader(name,value));res.end(await response.text());
        } catch { res.statusCode=503;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error:'LOCAL_API_UNAVAILABLE'})); }
      });
    },
  };
}
