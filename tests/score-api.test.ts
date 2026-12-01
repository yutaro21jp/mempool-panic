import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { LocalDatabase } from '../dev/sqlite';
import { ScoreApi, digest } from '../server/score-api';
import { Store } from '../server/db';
import { MockPayments } from '../server/payments';
import { advanceCourier, BALANCED_COURIER_RULES, COURIER_RULES, LEGACY_COURIER_RULES, SPARSE_COURIER_RULES, courierSpeed, createCourier, jumpCourier, visiblePackets, type CourierRules, type CourierState } from '../src/core/courier';
import { shuffledPacketEffect } from '../src/core/tx-effects';
import type { RunTicket } from '../src/score/contracts';

let dir:string,db:LocalDatabase,api:ScoreApi,store:Store,now:number,creates:number;
const owner='1'.repeat(64),other='2'.repeat(64);
async function call(path:string,body?:unknown,token=owner,origin?:string) {
  const response=await api.fetch(new Request(`http://localhost${path}`,{method:body===undefined?'GET':'POST',headers:{Authorization:`Bearer ${token}`,...(body===undefined?{}:{'Content-Type':'application/json'}),...(origin?{Origin:origin}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}));
  return {status:response.status,body:await response.json()};
}
function play(seed:number, rules:CourierRules=COURIER_RULES, observe?: (state:CourierState)=>void) {
  let state=createCourier(seed,rules);
  for(let n=0;n<10000 && state.status==='playing' && state.confirmations<2;n++) {
    const current=state.platforms.find(p=>p.index===state.landedIndex)!,next=state.platforms.find(p=>p.index===state.landedIndex+1)!;
    const packet=visiblePackets(state).find(p=>p.interior && p.platformIndex===state.landedIndex);
    if(state.grounded && (packet?state.x>=packet.x-courierSpeed(state)*.25:current.x+current.width-state.x<=32))state=jumpCourier(state,state.elapsedMs);
    state=advanceCourier(state,state.elapsedMs+8);observe?.(state);void next;
  }
  return advanceCourier(state,state.elapsedMs+10000);
}
async function verified(clientId='a'.repeat(32)) {
  const ticket=(await call('/api/runs/start',{clientId,effectSeed:42})).body as RunTicket;
  const result=play(ticket.effectSeed);expect(result.status).toBe('game-over');now+=result.elapsedMs+200;
  const finish={runId:ticket.id,endAtMs:result.elapsedMs,events:result.events};
  const response=await call('/api/runs/finish',{...finish,score:99999999});
  expect(response.status).toBe(200);expect(response.body.score).toBe(result.score);expect(result.score).toBeGreaterThan(0);
  return {ticket,result,finish};
}
beforeEach(async()=>{
  dir=await mkdtemp(join(tmpdir(),'mempool-scores-'));db=new LocalDatabase(join(dir,'scores.sqlite'));
  await db.migrate('migrations');store=new Store(db);now=Date.parse('2026-10-17T12:00:00Z');creates=0;
  const provider=new MockPayments(store),create=provider.create.bind(provider);provider.create=async(...args)=>{creates++;return create(...args);};
  api=new ScoreApi(db,provider,{now:()=>now,allowMockSettlement:true});
});
afterEach(async()=>{vi.restoreAllMocks();await rm(dir,{recursive:true,force:true});});
describe('verified all-time scores and optional payment API',()=>{
  it('rejects unsupported methods before allocating rate state while preserving OPTIONS and public GET',async()=>{
    const rate=vi.spyOn(api.store,'rate');
    for(const method of ['PUT','PATCH','DELETE','HEAD','X-AUDIT-0','X-AUDIT-1','x-audit-lower']){
      const response=await api.fetch(new Request('http://localhost/api/runs/start',{method,headers:{Authorization:`Bearer ${owner}`}}));
      expect(response.status).toBe(405);expect(response.headers.get('Allow')).toBe('GET, POST, OPTIONS');expect(response.headers.get('Cache-Control')).toBe('no-store');
    }
    expect(rate).not.toHaveBeenCalled();
    expect((await store.one<{count:number}>('SELECT COUNT(*) AS count FROM rate_limits'))?.count).toBe(0);
    expect((await api.fetch(new Request('http://localhost/api/runs/start',{method:'OPTIONS',headers:{Origin:'http://localhost'}}))).status).toBe(204);
    expect(rate).not.toHaveBeenCalled();
    expect((await api.fetch(new Request('http://localhost/api/leaderboard'))).status).toBe(200);
  });
  it('reclaims only expired abandoned starts even with payments disabled, and limits ordinary cleanup frequency',async()=>{
    const posted=await verified();
    const paid=(await call('/api/payments/invoice',{runId:posted.ticket.id,nickname:'permanent'})).body;
    await call('/api/dev/settle',{invoiceId:paid.id});
    const draft=await verified('b'.repeat(32));
    const abandoned=(await call('/api/runs/start',{clientId:'c'.repeat(32)})).body;
    now+=3*86400000;
    // Preserve starts still inside the finish window and the full retention grace.
    for(const [id,age] of [['finish-boundary',86400000],['cleanup-boundary',2*86400000]] as const)
      await store.write('INSERT INTO runs(id,owner_hash,client_id,date,rules,seed,started_at) VALUES(?,?,?,?,?,?,?)',id,'owner',id,'2026-10-17',COURIER_RULES,42,now-age);
    // Protect any invoice-linked legacy state as well, including a creating invoice.
    await store.write("INSERT INTO runs(id,owner_hash,client_id,date,rules,seed,started_at) VALUES('linked','owner','linked','2026-10-17',?,42,?)",COURIER_RULES,now-3*86400000);
    await store.write("INSERT INTO invoices(id,run_id,nickname,amount,mode,status,created_at,expires_at) VALUES('legacy','linked','legacy',21,'mock','creating',?,?)",now,now+300000);
    api=new ScoreApi(db,undefined,{now:()=>now});const prune=vi.spyOn(api.store,'pruneStartedRuns');
    expect((await call('/api/runs/start',{clientId:'d'.repeat(32)})).status).toBe(200);
    expect(await store.run(abandoned.id)).toBeNull();
    for(const id of [posted.ticket.id,draft.ticket.id,'finish-boundary','cleanup-boundary','linked'])expect(await store.run(id)).not.toBeNull();
    expect((await call('/api/leaderboard')).body.entries).toHaveLength(1);
    await call('/api/runs/start',{clientId:'e'.repeat(32)});expect(prune).toHaveBeenCalledTimes(1);
    now+=60001;await call('/api/runs/start',{clientId:'f'.repeat(32)});expect(prune).toHaveBeenCalledTimes(2);
    expect(await store.run('cleanup-boundary')).toBeNull();
    await api.sweep();expect(await store.run(draft.ticket.id)).not.toBeNull();
  });
  it('bounds each SQLite abandoned-run cleanup batch and drains the remaining backlog',async()=>{
    await store.write("WITH RECURSIVE seq(n) AS (SELECT 0 UNION ALL SELECT n+1 FROM seq WHERE n<512) INSERT INTO runs(id,owner_hash,client_id,date,rules,seed,started_at) SELECT 'old-'||n,'owner','old-'||n,'2026-10-17',?,42,? FROM seq",COURIER_RULES,now-3*86400000);
    expect(await store.pruneStartedRuns(now-2*86400000)).toBe(512);
    expect((await store.one<{count:number}>('SELECT COUNT(*) AS count FROM runs'))?.count).toBe(1);
    expect(await store.pruneStartedRuns(now-2*86400000)).toBe(1);
    expect(await store.pruneStartedRuns(now-2*86400000)).toBe(0);
  });
  it('keeps concurrent starts draining a backlog when an earlier deletion is slow',async()=>{
    await store.write("WITH RECURSIVE seq(n) AS (SELECT 0 UNION ALL SELECT n+1 FROM seq WHERE n<512) INSERT INTO runs(id,owner_hash,client_id,date,rules,seed,started_at) SELECT 'old-'||n,'owner','old-'||n,'2026-10-17',?,42,? FROM seq",COURIER_RULES,now-3*86400000);
    let release!:()=>void,entered!:()=>void,admitted!:()=>void;
    const blocked=new Promise<void>(r=>{release=r;}),deleting=new Promise<void>(r=>{entered=r;}),secondAdmitted=new Promise<void>(r=>{admitted=r;});
    const originalPrune=api.store.pruneStartedRuns.bind(api.store),originalRate=api.store.rate.bind(api.store);
    const prune=vi.spyOn(api.store,'pruneStartedRuns').mockImplementationOnce(async cutoff=>{entered();await blocked;return originalPrune(cutoff);});
    let admissions=0;vi.spyOn(api.store,'rate').mockImplementation(async(...args)=>{const result=await originalRate(...args);if(++admissions===2)admitted();return result;});
    const first=call('/api/runs/start',{clientId:'a'.repeat(32)});await deleting;
    const second=call('/api/runs/start',{clientId:'b'.repeat(32)});await secondAdmitted;
    await new Promise<void>(resolve=>setImmediate(resolve));release();
    expect((await Promise.all([first,second])).map(result=>result.status)).toEqual([200,200]);
    expect(prune).toHaveBeenCalledTimes(2);
    expect((await store.one<{count:number}>("SELECT COUNT(*) AS count FROM runs WHERE id LIKE 'old-%'"))?.count).toBe(0);
  });
  it('admits exactly the budget under concurrent SQLite rate checks without growing rejected counters',async()=>{
    const accepted=await Promise.all(Array.from({length:16},()=>store.rate('same-minute',now,8)));
    expect(accepted.filter(Boolean)).toHaveLength(8);
    expect((await store.one<{count:number}>('SELECT count FROM rate_limits WHERE key=?','same-minute'))?.count).toBe(8);
    expect(await store.rate('next-minute',now+60000,8)).toBe(true);
  });
  it.each([undefined,'unrelated',`Bearer ${owner}`,`Bearer ${other}`])('limits origin leaderboard reads with Authorization %s before reading entries',async authorization=>{
    const ip='203.0.113.7',headers=new Headers();
    if(authorization!==undefined)headers.set('Authorization',authorization);
    const read=(path='/api/leaderboard',clientIp=ip)=>api.fetch(new Request(`http://localhost${path}`,{headers}),clientIp);
    expect((await read()).status).toBe(200);
    await store.write('UPDATE rate_limits SET count=119');
    expect((await read('/api/leaderboard?fresh=0&unused=one')).status).toBe(200);
    expect((await store.one<{count:number}>('SELECT count FROM rate_limits'))?.count).toBe(120);
    const board=vi.spyOn(api.store,'all');
    const rejected=await read('/api/leaderboard?unused=two');
    expect(rejected.status).toBe(429);expect((await rejected.json()).error).toBe('RATE_LIMITED');
    expect(rejected.headers.get('Cache-Control')).toBe('no-store');expect(rejected.headers.get('Vercel-CDN-Cache-Control')).toBeNull();
    expect(board).not.toHaveBeenCalled();
    expect((await read('/api/leaderboard','203.0.113.8')).status).toBe(200);
    now+=60000;expect((await read()).status).toBe(200);
  });
  it('shares the GET budget across anonymous, rotated-token, fresh and duplicate-query leaderboard reads',async()=>{
    expect((await api.fetch(new Request('http://localhost/api/leaderboard'))).status).toBe(200);
    await store.write('UPDATE rate_limits SET count=120');
    const board=vi.spyOn(api.store,'all');
    for(const [path,authorization] of [
      ['/api/leaderboard',`Bearer ${other}`],
      ['/api/leaderboard?fresh=1',`Bearer ${owner}`],
      ['/api/leaderboard?fresh=1&fresh=0',`Bearer ${other}`],
      ['/api/leaderboard?fresh=0&fresh=1',''],
    ])expect((await api.fetch(new Request(`http://localhost${path}`,{headers:{Authorization:authorization}}))).status).toBe(429);
    expect(board).not.toHaveBeenCalled();
    expect((await api.fetch(new Request('http://localhost/api/leaderboard?fresh=1'))).status).toBe(401);
    expect((await api.fetch(new Request('http://localhost/api/challenge'))).status).toBe(200);
  });
  it('caches only successful anonymous public reads and keeps fresh, owned and error responses uncached',async()=>{
    for(const path of ['/api/leaderboard','/api/challenge']){
      const response=await api.fetch(new Request(`http://localhost${path}`));
      expect(response.status).toBe(200);expect(response.headers.get('Cache-Control')).toBe('public, max-age=0, must-revalidate');
      expect(response.headers.get('Vercel-CDN-Cache-Control')).toBe(`public, s-maxage=${path.endsWith('leaderboard')?900:30}, stale-while-revalidate=30`);
      if(path.endsWith('leaderboard'))expect((await response.json()).environment).toEqual({paymentMode:'mock'});
      const owned=await api.fetch(new Request(`http://localhost${path}`,{headers:{Authorization:`Bearer ${owner}`}}));
      expect(owned.headers.get('Vercel-CDN-Cache-Control')).toBeNull();expect(owned.headers.get('Cache-Control')).toBe('no-store');
    }
    const denied=await api.fetch(new Request('http://localhost/api/leaderboard?fresh=1'));
    expect(denied.status).toBe(401);expect(denied.headers.get('Vercel-CDN-Cache-Control')).toBeNull();
    const fresh=await api.fetch(new Request('http://localhost/api/leaderboard?fresh=1',{headers:{Authorization:`Bearer ${owner}`}}));
    expect(fresh.status).toBe(200);expect(fresh.headers.get('Cache-Control')).toBe('no-store');expect(fresh.headers.get('Vercel-CDN-Cache-Control')).toBeNull();
    const deniedOrigin=await api.fetch(new Request('http://localhost/api/leaderboard',{headers:{Origin:'https://unrelated.example'}}));
    expect(deniedOrigin.status).toBe(403);expect(deniedOrigin.headers.get('Vercel-CDN-Cache-Control')).toBeNull();
  });
  it('binds a per-run seed before play and keeps it immutable across idempotent starts',async()=>{
    const first=await call('/api/runs/start',{clientId:'a'.repeat(32),effectSeed:42,rulesVersion:COURIER_RULES});
    const again=await call('/api/runs/start',{clientId:'a'.repeat(32),effectSeed:2026});
    expect(again.body).toEqual(first.body);expect(first.body.effectSeed).toBe(42);
    const second=await call('/api/runs/start',{clientId:'b'.repeat(32),effectSeed:2026},other);
    expect(second.body.id).not.toBe(first.body.id);expect(second.body.effectSeed).toBe(2026);
    for(const effectSeed of [-1,1.5,0x100000000,'42',null]) expect((await call('/api/runs/start',{clientId:'c'.repeat(32),effectSeed})).body.error).toBe('INVALID_EFFECT_SEED');
    expect((await call('/api/runs/start',{clientId:'c'.repeat(32),rulesVersion:'unknown'})).body.error).toBe('INVALID_RULES');
    const generated=(await call('/api/runs/start',{clientId:'d'.repeat(32)})).body;
    expect(Number.isSafeInteger(generated.effectSeed)).toBe(true);expect(generated.effectSeed).toBeGreaterThanOrEqual(0);expect(generated.effectSeed).toBeLessThanOrEqual(0xffffffff);
  });
  it.each([LEGACY_COURIER_RULES,BALANCED_COURIER_RULES,SPARSE_COURIER_RULES] as const)('still verifies a previously started %s replay under its original rules',async rules=>{
    const seed=42,runId=crypto.randomUUID();
    await store.write('INSERT INTO runs(id,owner_hash,client_id,date,rules,seed,started_at) VALUES(?,?,?,?,?,?,?)',runId,await digest(owner),'f'.repeat(32),'2026-10-17',rules,seed,now);
    const result=play(seed,rules);now+=result.elapsedMs+200;
    const response=await call('/api/runs/finish',{runId,endAtMs:result.elapsedMs,events:result.events});
    expect(response.status).toBe(200);expect(response.body.score).toBe(result.score);expect(response.body.rulesVersion).toBe(rules);
  });
  it('recomputes score, accepts a lost-response retry and rejects changed finished logs',async()=>{
    const {finish,result}=await verified();
    const again=await call('/api/runs/finish',finish);expect(again.status).toBe(200);expect(again.body.score).toBe(result.score);
    expect((await call('/api/runs/finish',{...finish,events:[]})).status).toBe(409);
    expect((await call('/api/runs/finish',finish,other)).status).toBe(404);
  });
  it('replays a two-stage run from its bound seed, ignoring a replacement seed and claimed score at finish',async()=>{
    const seed=Array.from({length:1000},(_,n)=>n).find(seed=>shuffledPacketEffect(seed,0).tempo==='fast' && shuffledPacketEffect(seed,1).tempo==='fast')!;
    const ticket=(await call('/api/runs/start',{clientId:'a'.repeat(32),effectSeed:seed})).body as RunTicket;
    let strengthened=false;
    const result=play(seed,COURIER_RULES,state=>{strengthened ||= state.effect?.level===2;});
    expect(strengthened).toBe(true);expect(result.status).toBe('game-over');now+=result.elapsedMs+200;
    const response=await call('/api/runs/finish',{runId:ticket.id,endAtMs:result.elapsedMs,events:result.events,effectSeed:seed+1,score:999999});
    expect(response.status).toBe(200);expect(response.body.score).toBe(result.score);
    expect(response.body.delivered).toBe(result.delivered);expect(response.body.bonus).toBe(result.bonusPoints);
    expect((await store.run(ticket.id))?.seed).toBe(seed);
  });
  it('rejects too-fast, malformed and still-playing replays before any invoice can be created',async()=>{
    const ticket=(await call('/api/runs/start',{clientId:'a'.repeat(32)})).body as RunTicket;
    expect((await call('/api/runs/finish',{runId:ticket.id,endAtMs:100000,events:[]})).body.error).toBe('INVALID_TIME');
    expect((await call('/api/runs/finish',{runId:ticket.id,endAtMs:8,events:[]})).body.error).toBe('RUN_NOT_OVER');
    expect((await call('/api/runs/finish',{runId:ticket.id,endAtMs:16,events:[{action:'jump',atMs:1}]})).body.error).toBe('INVALID_REPLAY');
    expect((await call('/api/payments/invoice',{runId:ticket.id,nickname:'BADGER'})).body.error).toBe('RUN_NOT_VERIFIED');expect(creates).toBe(0);
  });
  it('creates one 21-sat invoice under concurrent clicks and only publishes after server confirmation',async()=>{
    const {ticket,result}=await verified();
    const responses=await Promise.all(Array.from({length:5},()=>call('/api/payments/invoice',{runId:ticket.id,nickname:'BADGER',amount:1})));
    expect(creates).toBe(1);expect(new Set(responses.map(r=>r.body.id)).size).toBe(1);expect(responses.every(r=>r.body.amountSats===21)).toBe(true);
    const id=responses[0].body.id;
    expect((await call('/api/leaderboard?date=2026-10-17')).body.entries).toHaveLength(0);
    expect((await call(`/api/payments/status?invoiceId=${id}`)).body.status).toBe('pending');
    expect((await call(`/api/payments/status?invoiceId=${id}`,undefined,other)).status).toBe(404);
    const paid=await call('/api/dev/settle',{invoiceId:id});expect(paid.body.status).toBe('posted');expect(paid.body.rank).toBe(1);
    await call('/api/dev/settle',{invoiceId:id});await call('/api/payments/invoice',{runId:ticket.id,nickname:'CHANGED'});
    const board=(await call('/api/leaderboard?date=2026-10-17')).body.entries;
    expect(board).toHaveLength(1);expect(board[0].nickname).toBe('BADGER');expect(board[0].score).toBe(result.score);expect(creates).toBe(1);
  });
  it('recovers settlement after a browser closes and after invoice expiry, without creating a second invoice',async()=>{
    const {ticket}=await verified();const invoice=(await call('/api/payments/invoice',{runId:ticket.id,nickname:'日本のバッジャー'})).body;
    now+=400000;expect((await call(`/api/payments/status?invoiceId=${invoice.id}`)).body.status).toBe('expired');
    const row=(await store.invoice(invoice.id))!;await store.write('INSERT INTO mock_settlements(provider_id) VALUES(?)',row.provider_id);
    const recovered=new ScoreApi(db,new MockPayments(store),{now:()=>now});await recovered.sweep();
    expect((await call(`/api/payments/status?invoiceId=${invoice.id}`)).body.status).toBe('posted');
    expect((await call('/api/leaderboard?date=2026-10-17')).body.entries).toHaveLength(1);expect(creates).toBe(1);
  });
  it('keeps paid records across days, orders ties by confirmed registration and rejects unsafe names',async()=>{
    const first=await verified();expect((await call('/api/payments/invoice',{runId:first.ticket.id,nickname:'<script>'})).status).toBe(400);
    const one=(await call('/api/payments/invoice',{runId:first.ticket.id,nickname:'FIRST'})).body;await call('/api/dev/settle',{invoiceId:one.id});now+=100;
    const second=await verified('b'.repeat(32));const two=(await call('/api/payments/invoice',{runId:second.ticket.id,nickname:'SECOND'})).body;await call('/api/dev/settle',{invoiceId:two.id});
    const board=(await call('/api/leaderboard?date=2026-10-17')).body.entries;expect(board.map((e:{nickname:string})=>e.nickname)).toEqual(['FIRST','SECOND']);
    now=Date.UTC(2026,9,18,12);
    expect((await call('/api/leaderboard')).body.scope).toBe('all-time');
    expect((await call('/api/leaderboard?date=2026-10-18')).body.entries).toHaveLength(2);
    const nextDay=await verified('c'.repeat(32));
    expect(nextDay.ticket.date).not.toBe(first.ticket.date);
    const third=(await call('/api/payments/invoice',{runId:nextDay.ticket.id,nickname:'FIRST'})).body;
    const paid=(await call('/api/dev/settle',{invoiceId:third.id})).body;
    const all=(await call('/api/leaderboard')).body.entries;
    expect(all).toHaveLength(3);expect(all.filter((e:{nickname:string})=>e.nickname==='FIRST')).toHaveLength(2);
    expect(all.find((e:{runId:string})=>e.runId===third.runId).rank).toBe(paid.rank);
    await expect(store.write('UPDATE leaderboard_entries SET nickname=? WHERE run_id=?','changed',first.ticket.id)).rejects.toThrow('cannot be changed');
    await expect(store.write('DELETE FROM leaderboard_entries WHERE run_id=?',first.ticket.id)).rejects.toThrow('cannot be deleted');
  });
  it('keeps dev settlement disabled in a production API and enforces origin and rate limits',async()=>{
    expect((await call('/api/runs/start',{clientId:'a'.repeat(32)},owner,'https://evil.example')).status).toBe(403);
    api=new ScoreApi(db,new MockPayments(store),{now:()=>now});expect((await call('/api/dev/settle',{invoiceId:'fake'})).status).toBe(404);
    // Fill the DB bucket directly, then exercise the same public request boundary.
    await store.write('UPDATE rate_limits SET count=60');expect((await call('/api/runs/start',{clientId:'b'.repeat(32)})).status).toBe(429);
  });
  it('rolls an entire local SQLite batch back when its second write fails',async()=>{
    await expect(db.batch([
      db.prepare('INSERT INTO rate_limits(key,count,expires_at) VALUES(?,?,?)').bind('rollback',1,now),
      db.prepare('INSERT INTO invoices(id,run_id,nickname,amount,mode,status,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?)').bind('bad','missing','BAD',20,'mock','pending',now,now),
    ])).rejects.toThrow();
    expect(await store.one('SELECT key FROM rate_limits WHERE key=?','rollback')).toBeNull();
  });
  it('accepts one-character and two-character display names, rejecting blank or overlong names',async()=>{
    const first=await verified();
    for(const nickname of ['', '   ', 'a'.repeat(17)])expect((await call('/api/payments/invoice',{runId:first.ticket.id,nickname})).body.error).toBe('INVALID_NICKNAME');
    expect((await call('/api/payments/invoice',{runId:first.ticket.id,nickname:'あ'})).body.nickname).toBe('あ');
    const second=await verified('b'.repeat(32));
    expect((await call('/api/payments/invoice',{runId:second.ticket.id,nickname:'AB'})).body.nickname).toBe('AB');
  });
  it('rotates reconciliation past old invoices even when every relay request fails',async()=>{
    const {ticket}=await verified();
    for(let n=0;n<25;n++){
      await store.write("INSERT INTO runs(id,owner_hash,client_id,date,rules,seed,started_at) SELECT ?,owner_hash,?,date,rules,seed,started_at FROM runs WHERE id=?",`r${n}`,`client${n}`,ticket.id);
      await store.write("INSERT INTO invoices(id,run_id,nickname,amount,mode,status,provider_id,created_at,expires_at) VALUES(?,?,?,21,'mock','expired',?,?,?)",`i${n}`,`r${n}`,'A',`p${n}`,now-1000,now-1);
    }
    const checked=new Set<string>();
    const broken={mode:'mock' as const,create:async()=>{throw new Error('unused');},settled:async(row:{id:string})=>{checked.add(row.id);throw new Error('Offline');}};
    const recovery=new ScoreApi(db,broken,{now:()=>now});
    await recovery.sweep();expect(checked.size).toBe(20);now+=120000;
    await recovery.sweep();expect(checked.size).toBe(25);
  });
});
