import { BALANCED_COURIER_RULES, COURIER_RULES, LEGACY_COURIER_RULES, SPARSE_COURIER_RULES, replayCourier, type CourierRules } from '../src/core/courier.js';
import { MAX_EVENTS, MAX_VERIFIED_MS, SCORE_PRICE_SATS, runContext, type InvoiceView, type LeaderboardEntry, type VerifiedScore } from '../src/score/contracts.js';
import { RUN_CLEANUP_BATCH, Store, type Database, type InvoiceRow, type RunRow } from './db.js';
import type { PaymentProvider } from './payments.js';

class ApiError extends Error { constructor(readonly status: number, readonly code: string) { super(code); } }
const fail = (status: number, code: string): never => { throw new ApiError(status, code); };
const encoder = new TextEncoder();
function cachePublic(headers:Headers,request:Request,seconds=30):void {
  if(request.headers.has('Authorization'))return;
  headers.set('Cache-Control','public, max-age=0, must-revalidate');
  headers.set('Vercel-CDN-Cache-Control',`public, s-maxage=${seconds}, stale-while-revalidate=30`);
}
export async function digest(value: string): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)))].map(n=>n.toString(16).padStart(2,'0')).join('');
}
const scoreView = (run: RunRow): VerifiedScore => ({ runId:run.id, date:run.date, score:run.score!, delivered:run.delivered!, bonus:run.bonus!, endAtMs:run.end_ms!, rulesVersion:run.rules });

export class ScoreApi {
  readonly store: Store;
  private nextRunCleanup=0;
  private runCleanup?:Promise<void>;
  constructor(db: Database, private readonly provider?: PaymentProvider, private readonly options: {
    now?: ()=>number; origins?: string[]; allowMockSettlement?: boolean; local?: boolean;
  } = {}) { this.store = new Store(db); }
  private now() { return this.options.now?.() ?? Date.now(); }
  private environment() {return {paymentMode:this.provider?.mode ?? 'disabled',...(this.options.local?{local:true}:{})};}
  private async rateLimit(ip:string,method:'GET'|'POST'):Promise<void> {
    const now=this.now(),bucket=Math.floor(now/60000);
    if(!await this.store.rate(`${await digest(ip)}:${bucket}:${method}`,now,method==='GET'?120:60))fail(429,'RATE_LIMITED');
  }
  async fetch(request: Request, ip = 'local'): Promise<Response> {
    const method=request.method;
    const origin = request.headers.get('Origin'), url = new URL(request.url);
    const allowed = !origin || origin === url.origin || this.options.origins?.includes(origin);
    const headers = new Headers({ 'Content-Type':'application/json', 'Cache-Control':'no-store', 'Vary':'Origin', 'X-Content-Type-Options':'nosniff' });
    if (origin && allowed) { headers.set('Access-Control-Allow-Origin',origin); headers.set('Access-Control-Allow-Headers','Authorization,Content-Type'); headers.set('Access-Control-Allow-Methods','GET,POST,OPTIONS'); }
    try {
      if (!allowed) fail(403,'ORIGIN_DENIED');
      if(method!=='GET' && method!=='POST' && method!=='OPTIONS') {headers.set('Allow','GET, POST, OPTIONS');return fail(405,'METHOD_NOT_ALLOWED');}
      if (method === 'OPTIONS') return new Response(null,{status:204,headers});
      if (method === 'GET' && url.pathname === '/api/challenge') {
        cachePublic(headers,request);
        return Response.json({ ...runContext(new Date(this.now()).toISOString().slice(0,10)), ...this.environment() },{headers});
      }
      if (method === 'GET' && url.pathname === '/api/leaderboard' && url.searchParams.get('fresh')!=='1') {
        // Cache misses and Authorization-bearing public reads share the owned GET budget.
        await this.rateLimit(ip,method);
        const entries = await this.board();
        // Fifteen minutes gives Neon's five-minute idle suspension room to run.
        // A just-paid owner still uses the uncached authenticated fresh path.
        cachePublic(headers,request,900);
        return Response.json({ scope:'all-time', entries, environment:this.environment() },{headers});
      }
      const token = request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
      if (!token) fail(401,'AUTH_REQUIRED');
      const owner = await digest(token!);
      await this.rateLimit(ip,method);
      let body: Record<string,unknown> = {};
      if (method === 'POST') {
        if (!request.headers.get('Content-Type')?.startsWith('application/json')) fail(415,'JSON_REQUIRED');
        const reader=request.body?.getReader();const chunks:Uint8Array[]=[];let size=0;
        if(reader)while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>750000){await reader.cancel();fail(413,'TOO_LARGE');}chunks.push(chunk.value);}
        const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
        const raw=new TextDecoder().decode(bytes);
        try { body = JSON.parse(raw); } catch { fail(400,'INVALID_JSON'); }
        if (!body || Array.isArray(body) || typeof body!=='object') fail(400,'INVALID_JSON');
      }
      let result: unknown;
      if (method === 'POST' && url.pathname === '/api/runs/start') result = await this.start(owner,body);
      else if (method === 'POST' && url.pathname === '/api/runs/finish') result = await this.finish(owner,body);
      else if (method === 'POST' && url.pathname === '/api/payments/invoice') result = await this.invoice(owner,body);
      else if (method === 'GET' && url.pathname === '/api/payments/status') result = await this.status(owner,url.searchParams.get('invoiceId') ?? '');
      else if (method === 'GET' && url.pathname === '/api/leaderboard') result = {scope:'all-time',entries:await this.board(),environment:this.environment()};
      else if (method === 'POST' && url.pathname === '/api/dev/settle') {
        if (!this.options.allowMockSettlement || this.provider?.mode!=='mock') fail(404,'NOT_FOUND');
        const invoice = await this.ownedInvoice(owner,String(body.invoiceId ?? ''));
        if (invoice.expires_at<=this.now()) fail(409,'INVOICE_EXPIRED');
        await this.store.write('INSERT INTO mock_settlements(provider_id) VALUES(?) ON CONFLICT DO NOTHING',invoice.provider_id);
        result = await this.status(owner,invoice.id);
      } else fail(404,'NOT_FOUND');
      return Response.json(result,{headers});
    } catch (error) {
      return Response.json({ error:error instanceof ApiError?error.code:'SERVICE_UNAVAILABLE' },{status:error instanceof ApiError?error.status:503,headers});
    }
  }
  private async ownedRun(owner: string, id: unknown) {
    if (typeof id!=='string' || id.length>80) fail(400,'INVALID_RUN');
    const run = await this.store.run(id as string);
    if (!run || run.owner_hash!==owner) fail(404,'RUN_NOT_FOUND');
    return run!;
  }
  private async start(owner: string, body: Record<string,unknown>) {
    if (typeof body.clientId!=='string' || !/^[a-f0-9]{32}$/.test(body.clientId)) fail(400,'INVALID_CLIENT_ID');
    if (body.rulesVersion !== undefined && body.rulesVersion !== COURIER_RULES) fail(400,'INVALID_RULES');
    if (body.effectSeed !== undefined && (!Number.isSafeInteger(body.effectSeed) || (body.effectSeed as number) < 0 || (body.effectSeed as number) > 0xffffffff)) fail(400,'INVALID_EFFECT_SEED');
    await this.cleanupRuns();
    const context = runContext(new Date(this.now()).toISOString().slice(0,10));
    // The browser may propose its cryptographic seed so free play never waits
    // for a network round trip. It is immutable once bound to this run ID.
    const seed = body.effectSeed === undefined ? crypto.getRandomValues(new Uint32Array(1))[0] : body.effectSeed as number;
    await this.store.write('INSERT INTO runs(id,owner_hash,client_id,date,rules,seed,started_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING',crypto.randomUUID(),owner,body.clientId as string,context.date,context.rulesVersion,seed,this.now());
    const run = (await this.store.one<RunRow>('SELECT * FROM runs WHERE owner_hash=? AND client_id=?',owner,body.clientId as string))!;
    return { id:run.id,date:run.date,rulesVersion:run.rules,effectSeed:run.seed,startedAt:run.started_at,paymentMode:this.provider?.mode ?? 'disabled',...(this.options.local?{local:true}:{}) };
  }
  private async finish(owner: string, body: Record<string,unknown>) {
    const run = await this.ownedRun(owner,body.runId), end = body.endAtMs;
    if (![COURIER_RULES,SPARSE_COURIER_RULES,BALANCED_COURIER_RULES,LEGACY_COURIER_RULES].includes(run.rules) || !Number.isSafeInteger(end) || (end as number)<8 || (end as number)>MAX_VERIFIED_MS || (end as number)%8 || !Array.isArray(body.events) || body.events.length>MAX_EVENTS) fail(400,'INVALID_REPLAY');
    const events = body.events as { atMs:number; action:'jump' }[];
    if (events.some(event=>!event || typeof event!=='object' || Object.keys(event).some(k=>!['atMs','action'].includes(k)))) fail(400,'INVALID_REPLAY');
    const fingerprint = await digest(JSON.stringify({end,events}));
    if (run.status==='verified') { if (run.finish_hash!==fingerprint) fail(409,'RUN_ALREADY_FINISHED'); return scoreView(run); }
    if ((end as number)>this.now()-run.started_at+2000 || this.now()-run.started_at>86400000) fail(400,'INVALID_TIME');
    let replay;
    try { replay = replayCourier(events,end as number,run.seed,run.rules as CourierRules); } catch { fail(400,'INVALID_REPLAY'); }
    if (replay!.status!=='game-over' || replay!.elapsedMs!==end) fail(400,'RUN_NOT_OVER');
    await this.store.write("UPDATE runs SET status='verified',finish_hash=?,events_json=?,end_ms=?,score=?,delivered=?,bonus=? WHERE id=? AND status='started'",fingerprint,JSON.stringify(events),end as number,replay!.score,replay!.delivered,replay!.bonusPoints,run.id);
    const saved = (await this.store.run(run.id))!;
    if (saved.finish_hash!==fingerprint) fail(409,'RUN_ALREADY_FINISHED');
    return scoreView(saved);
  }
  private async invoice(owner: string, body: Record<string,unknown>) {
    if (!this.provider) fail(503,'PAYMENTS_NOT_CONFIGURED');
    const run = await this.ownedRun(owner,body.runId);
    if (run.status!=='verified') fail(409,'RUN_NOT_VERIFIED');
    const nickname = typeof body.nickname==='string' ? body.nickname.normalize('NFC').trim() : '';
    if (!/^[\p{L}\p{N}_. -]{1,16}$/u.test(nickname)) fail(400,'INVALID_NICKNAME');
    const id = crypto.randomUUID(), now = this.now();
    await this.store.write("INSERT INTO invoices(id,run_id,nickname,amount,mode,status,created_at,expires_at) VALUES(?,?,?,?,?,'creating',?,?) ON CONFLICT DO NOTHING",id,run.id,nickname,SCORE_PRICE_SATS,this.provider!.mode,now,now+300000);
    let invoice = (await this.store.one<InvoiceRow>('SELECT * FROM invoices WHERE run_id=?',run.id))!;
    let claimed = invoice.id===id;
    if (!claimed && (invoice.status==='failed' || (invoice.status==='creating' && now-invoice.created_at>30000))) {
      const claim = await this.store.write("UPDATE invoices SET status='creating',created_at=? WHERE id=? AND provider_id IS NULL AND (status='failed' OR (status='creating' AND created_at<?))",now,invoice.id,now-30000);
      claimed = claim.meta?.changes===1;
    }
    if (claimed) {
      try {
        const created = await this.provider!.create(invoice.id,now);
        await this.store.write("UPDATE invoices SET status='pending',provider_id=?,bolt11=?,expires_at=?,data_json=? WHERE id=? AND status='creating'",created.providerId,created.bolt11 ?? null,created.expiresAt,JSON.stringify(created.data ?? null),invoice.id);
      } catch {
        await this.store.write("UPDATE invoices SET status='failed' WHERE id=? AND provider_id IS NULL",invoice.id);
        fail(503,'INVOICE_UNAVAILABLE');
      }
      invoice = (await this.store.invoice(invoice.id))!;
    }
    return this.invoiceView(invoice);
  }
  private async ownedInvoice(owner: string,id: string) {
    const invoice = await this.store.invoice(id); if (!invoice) fail(404,'INVOICE_NOT_FOUND');
    await this.ownedRun(owner,invoice!.run_id); return invoice!;
  }
  private async status(owner: string,id: string) {
    const invoice = await this.ownedInvoice(owner,id);
    if(invoice.status==='creating' && !invoice.provider_id && this.now()-invoice.created_at>30000)await this.store.write("UPDATE invoices SET status='failed' WHERE id=? AND status='creating' AND provider_id IS NULL",invoice.id);
    await this.reconcile(invoice);
    return this.invoiceView((await this.store.invoice(invoice.id))!);
  }
  async reconcile(invoice: InvoiceRow) {
    if (!this.provider || invoice.mode!==this.provider.mode || !invoice.provider_id || invoice.status==='posted') return;
    // Query even after expiry: a confirmed late receipt must still recover.
    try {
      if (await this.provider.settled(invoice)) await this.store.publish(invoice,this.now());
      else if (invoice.expires_at<=this.now()) await this.store.write("UPDATE invoices SET status='expired' WHERE id=? AND status='pending'",invoice.id);
    } finally {
      // Failed relays must not trap the oldest 20 invoices at the head forever.
      await this.store.write('UPDATE invoices SET last_checked_at=? WHERE id=?',this.now(),invoice.id);
    }
  }
  private async cleanupRuns(force=false) {
    // Recheck the cooldown after an in-flight batch: concurrent starts must
    // continue draining a full batch instead of all skipping a slow deletion.
    while(this.runCleanup)await this.runCleanup;
    const now=this.now();if(!force && now<this.nextRunCleanup)return;
    // The extra day is a grace period beyond the 24-hour finish window.
    const work=this.store.pruneStartedRuns(now-2*86400000).then(count=>{
      this.nextRunCleanup=count>=RUN_CLEANUP_BATCH?0:this.now()+60000;
    }).catch(error=>{this.nextRunCleanup=0;throw error;});
    this.runCleanup=work;
    try{await work;}finally{if(this.runCleanup===work)this.runCleanup=undefined;}
  }
  async sweep() {
    await this.cleanupRuns(true);
    const invoices = await this.store.all<InvoiceRow>("SELECT * FROM invoices WHERE status IN ('pending','expired') AND created_at>? ORDER BY last_checked_at,created_at,id LIMIT 20",this.now()-7*86400000);
    await Promise.allSettled(invoices.map(invoice=>this.reconcile(invoice)));
    await this.store.write('DELETE FROM rate_limits WHERE expires_at<?',this.now());
  }
  private async invoiceView(invoice: InvoiceRow): Promise<InvoiceView> {
    const run = (await this.store.run(invoice.run_id))!;
    const rank = invoice.status==='posted' ? (await this.store.one<{rank:number}>('SELECT 1+COUNT(*) AS rank FROM leaderboard_entries WHERE (score>? OR (score=? AND (posted_at<? OR (posted_at=? AND run_id<?))))',run.score!,run.score!,invoice.paid_at!,invoice.paid_at!,run.id))?.rank : undefined;
    return { id:invoice.id,runId:run.id,nickname:invoice.nickname,amountSats:invoice.amount,status:invoice.status,mock:invoice.mode==='mock',bolt11:invoice.bolt11 ?? undefined,expiresAt:invoice.expires_at,rank };
  }
  private async board(): Promise<LeaderboardEntry[]> {
    const entries = await this.store.all<Omit<LeaderboardEntry,'rank'>>('SELECT nickname,score,posted_at AS "postedAt",run_id AS "runId" FROM leaderboard_entries ORDER BY score DESC,posted_at,run_id LIMIT 50');
    return entries.map((entry,i)=>({...entry,rank:i+1}));
  }
}
