import {afterAll,beforeAll,beforeEach,describe,expect,it,vi} from 'vitest';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {PostgresDatabase,postgresQuery,type SqlPool,type QueryResult} from '../server/postgres';
import {ScoreApi} from '../server/score-api';
import {vercelHandler} from '../server/vercel-handler';
import {advanceCourier,createCourier} from '../src/core/courier';

let engine:PGlite,db:PostgresDatabase,api:ScoreApi,now:number;
const paid=new Set<string>(),owner='1'.repeat(64);
beforeAll(async()=>{
  engine=new PGlite();
  for(const name of (await readdir('migrations/postgres')).filter(name=>/^\d+.*\.sql$/.test(name)).sort())await engine.exec(await readFile(`migrations/postgres/${name}`,'utf8'));
  // PGlite has one session: hold it for the entire explicit transaction.
  let tail=Promise.resolve();
  const acquire=async()=>{let release!:()=>void;const before=tail;tail=new Promise<void>(r=>{release=r;});await before;return release;};
  const query=async(sql:string,values?:unknown[]):Promise<QueryResult>=>{
    const result=await engine.query(sql,values);return {rows:result.rows,rowCount:result.affectedRows ?? 0};
  };
  const pool:SqlPool={
    query:async(sql,values)=>{const release=await acquire();try{return await query(sql,values);}finally{release();}},
    connect:async()=>{const release=await acquire();return {query,release};},
  };
  db=new PostgresDatabase(pool);
},20000);
beforeEach(async()=>{
  await engine.exec('TRUNCATE leaderboard_entries,invoices,runs,rate_limits,maintenance_jobs CASCADE');
  paid.clear();now=Date.UTC(2026,9,17,12);
  api=new ScoreApi(db,{mode:'wos',create:async id=>({providerId:id,expiresAt:now+300000}),settled:async invoice=>paid.has(invoice.id)},{now:()=>now});
});
afterAll(async()=>{await engine?.close();});
async function call(path:string,body?:unknown,token=owner){
  const response=await api.fetch(new Request(`https://arcade.example${path}`,{method:body===undefined?'GET':'POST',headers:{authorization:`Bearer ${token}`,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})}));
  return {status:response.status,body:await response.json()};
}
async function invoice(clientId='a'.repeat(32)){
  const ticket=(await call('/api/runs/start',{clientId})).body;
  const result=advanceCourier(createCourier(ticket.effectSeed),10000);now+=result.elapsedMs+100;
  expect((await call('/api/runs/finish',{runId:ticket.id,endAtMs:result.elapsedMs,events:result.events})).status).toBe(200);
  const response=await call('/api/payments/invoice',{runId:ticket.id,nickname:'yutaro'});
  expect(response.status).toBe(200);return response.body;
}
describe('PostgreSQL score storage and Vercel request boundary',()=>{
  it('rejects rewritten unsupported methods before any PostgreSQL rate write',async()=>{
    const rate=vi.spyOn(api.store,'rate'),handler=vercelHandler(api,{});
    try {
      for(const method of ['PATCH','X-AUDIT-0','X-AUDIT-1'])expect((await handler(new Request('https://arcade.example/api?_route=runs/start',{method,headers:{Authorization:`Bearer ${owner}`}}))).status).toBe(405);
      expect(rate).not.toHaveBeenCalled();
      expect((await db.prepare('SELECT COUNT(*) AS count FROM rate_limits').first<{count:number}>())?.count).toBe(0);
    }finally{rate.mockRestore();}
  });
  it('prunes only expired abandoned PostgreSQL runs, in bounded batches, with payments disabled',async()=>{
    const paidInvoice=await invoice();paid.add(paidInvoice.id);await call(`/api/payments/status?invoiceId=${paidInvoice.id}`);
    now+=3*86400000;
    await db.prepare("WITH RECURSIVE seq(n) AS (SELECT 0 UNION ALL SELECT n+1 FROM seq WHERE n<512) INSERT INTO runs(id,owner_hash,client_id,date,rules,seed,started_at) SELECT 'old-'||n,'owner','old-'||n,'2026-10-17','block-run-8',42,? FROM seq").bind(now-3*86400000).run();
    for(const [id,status,age] of [['draft','verified',3*86400000],['active','started',86400000],['boundary','started',2*86400000],['linked','started',3*86400000]] as const)
      await db.prepare('INSERT INTO runs(id,owner_hash,client_id,date,rules,seed,started_at,status) VALUES(?,?,?,?,?,?,?,?)').bind(id,'owner',id,'2026-10-17','block-run-8',42,now-age,status).run();
    await db.prepare("INSERT INTO invoices(id,run_id,nickname,amount,mode,status,created_at,expires_at) VALUES('legacy','linked','legacy',21,'wos','failed',?,?)").bind(now,now).run();
    api=new ScoreApi(db,undefined,{now:()=>now});
    expect(await api.store.pruneStartedRuns(now-2*86400000)).toBe(512);
    expect(await api.store.pruneStartedRuns(now-2*86400000)).toBe(1);
    expect(await api.store.pruneStartedRuns(now-2*86400000)).toBe(0);
    for(const id of ['draft','active','boundary','linked',paidInvoice.runId])expect(await api.store.run(id)).not.toBeNull();
    await api.sweep();expect((await call('/api/leaderboard')).body.entries).toHaveLength(1);
    now+=1;await api.sweep();expect(await api.store.run('boundary')).toBeNull();
    for(const id of ['draft','active','linked',paidInvoice.runId])expect(await api.store.run(id)).not.toBeNull();
  });
  it('admits exactly the budget under concurrent PostgreSQL rate checks without growing rejected counters',async()=>{
    const accepted=await Promise.all(Array.from({length:16},()=>api.store.rate('same-minute',now,8)));
    expect(accepted.filter(Boolean)).toHaveLength(8);
    expect((await db.prepare('SELECT count FROM rate_limits WHERE key=?').bind('same-minute').first<{count:number}>())?.count).toBe(8);
    expect(await api.store.rate('next-minute',now+60000,8)).toBe(true);
  });
  it('binds hostile values and does not replace question marks inside SQL literals',async()=>{
    expect(postgresQuery("SELECT '?' AS label, ? AS value -- ?\n",["'; DROP TABLE runs; --"]).text).toBe("SELECT '?' AS label, $1 AS value -- ?\n");
    const row=await db.prepare("SELECT '?' AS label, ?::text AS value").bind("'; DROP TABLE runs; --").first<{label:string;value:string}>();
    expect(row?.value).toContain('DROP TABLE');expect(row?.label).toBe('?');
    expect(()=>postgresQuery('SELECT ?',[1,2])).toThrow('parameter mismatch');
  });
  it('publishes only after payment confirmation and repeats it exactly once',async()=>{
    const created=await invoice();expect((await call('/api/leaderboard')).body.entries).toHaveLength(0);
    expect((await call(`/api/payments/status?invoiceId=${created.id}`,undefined,'2'.repeat(64))).status).toBe(404);
    paid.add(created.id);
    const settled=(await call(`/api/payments/status?invoiceId=${created.id}`)).body;
    expect(settled.status).toBe('posted');expect(settled.rank).toBe(1);
    await call(`/api/payments/status?invoiceId=${created.id}`);
    const entries=(await call('/api/leaderboard')).body.entries;
    expect(entries).toHaveLength(1);expect(entries[0].runId).toBe(created.runId);expect(typeof entries[0].postedAt).toBe('number');
  });
  it('rolls back all writes when a PostgreSQL transaction fails',async()=>{
    const created=await invoice();
    await expect(db.batch([db.prepare("UPDATE invoices SET status='posted' WHERE id=?").bind(created.id),db.prepare('INSERT INTO missing_table VALUES(?)').bind('fail')])).rejects.toThrow();
    expect((await db.prepare('SELECT status FROM invoices WHERE id=?').bind(created.id).first<{status:string}>())?.status).toBe('pending');
  });
  it('keeps same-name records over midnight and refuses edits or deletion of a published record',async()=>{
    const first=await invoice();paid.add(first.id);await call(`/api/payments/status?invoiceId=${first.id}`);
    now+=86400000;
    const second=await invoice('b'.repeat(32));paid.add(second.id);await call(`/api/payments/status?invoiceId=${second.id}`);
    const before=(await call('/api/leaderboard')).body.entries;
    expect(before).toHaveLength(2);expect(before.map((entry:{nickname:string})=>entry.nickname)).toEqual(['yutaro','yutaro']);
    await expect(db.prepare('UPDATE leaderboard_entries SET nickname=? WHERE run_id=?').bind('someone else',first.runId).run()).rejects.toThrow('cannot be changed');
    await expect(db.prepare('DELETE FROM leaderboard_entries WHERE run_id=?').bind(first.runId).run()).rejects.toThrow('cannot be changed');
    expect((await call('/api/leaderboard')).body.entries).toEqual(before);
  });
  it('leases background reconciliation so concurrent visits do not duplicate it',async()=>{
    expect((await Promise.all([db.claimSweep(now),db.claimSweep(now)])).filter(Boolean)).toHaveLength(1);
    expect(await db.claimSweep(now+120001)).toBe(true);
  });
  it('rejects over-budget rewritten leaderboard reads before PostgreSQL entries or maintenance leases',async()=>{
    const pending:Promise<unknown>[]=[],claim=vi.fn(()=>db.claimSweep(now));
    const handler=vercelHandler(api,{ip:()=> '203.0.113.7',schedule:work=>pending.push(work),claimSweep:claim});
    expect((await handler(new Request('https://arcade.example/api?_route=leaderboard'))).status).toBe(200);
    await Promise.all(pending);pending.length=0;claim.mockClear();
    await db.prepare('UPDATE rate_limits SET count=120').run();
    const board=vi.spyOn(api.store,'all');
    try{
      for(const authorization of [undefined,'unrelated',`Bearer ${owner}`]){
        const response=await handler(new Request('https://arcade.example/api?_route=leaderboard&cache_bust=1',{headers:authorization===undefined?{}:{Authorization:authorization}}));
        expect(response.status).toBe(429);expect(response.headers.get('Vercel-CDN-Cache-Control')).toBeNull();
      }
      expect(board).not.toHaveBeenCalled();expect(claim).not.toHaveBeenCalled();expect(pending).toHaveLength(0);
    }finally{board.mockRestore();}
  });
  it('routes Vercel rewrites, protects cron and leaves mock settlement unavailable',async()=>{
    const sweep=vi.spyOn(api,'sweep').mockResolvedValue();const pending:Promise<unknown>[]=[];
    const handler=vercelHandler(api,{cronSecret:'test-only',schedule:work=>pending.push(work),claimSweep:()=>db.claimSweep(now)});
    const response=await handler(new Request('https://arcade.example/api?_route=leaderboard'));
    expect((await response.json()).scope).toBe('all-time');await Promise.all(pending);expect(sweep).toHaveBeenCalledTimes(1);
    await handler(new Request('https://arcade.example/api?_route=challenge'));
    expect(pending).toHaveLength(1);expect(sweep).toHaveBeenCalledTimes(1);
    expect((await handler(new Request('https://arcade.example/api?_route=cron/payments'))).status).toBe(401);
    expect((await handler(new Request('https://arcade.example/api?_route=cron/payments',{headers:{authorization:'Bearer test-only'}}))).status).toBe(200);
    expect((await call('/api/dev/settle',{invoiceId:'fake'})).status).toBe(404);
    sweep.mockRestore();
  });
  it('keeps Vercel payment routes unavailable when the server database is not configured',async()=>{
    vi.stubEnv('DATABASE_URL','');
    try{
      const {default:entry}=await import('../api/index');
      const response=await entry.fetch(new Request('https://arcade.example/api?_route=challenge'));
      expect(response.status).toBe(503);expect((await response.json()).error).toBe('SCORES_NOT_CONFIGURED');
    }finally{vi.unstubAllEnvs();}
  });
});
