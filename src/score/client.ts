import type { FinishedRun, InvoiceView, LeaderboardResponse, RunTicket, ScoreResult, VerifiedScore, ScoreEnvironment } from './contracts';
import { COURIER_RULES } from '../core/courier';

const SESSION_KEY='mempool-panic:score-owner';
const OUTBOX_KEY='mempool-panic:score-outbox';
export const randomHex = (bytes=16) => [...crypto.getRandomValues(new Uint8Array(bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
export const randomEffectSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
export interface SavedPost { result: ScoreResult; verified?: VerifiedScore; invoice?: InvoiceView; nickname?: string }
export class ScoreClient {
  readonly token: string;
  readonly outbox: SavedPost[]=[];
  storageAvailable=true;
  private readonly reads=new Map<string,Promise<unknown>>();
  private readonly base = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/,'') ?? '';
  constructor() {
    let token=randomHex(32);
    try {
      const saved=localStorage.getItem(SESSION_KEY);
      if (saved && /^[a-f0-9]{64}$/.test(saved)) token=saved;
      localStorage.setItem(SESSION_KEY,token);
      const outbox=JSON.parse(localStorage.getItem(OUTBOX_KEY) ?? '[]');
      if (Array.isArray(outbox)) for(const post of outbox) if(post?.result?.ticket?.id && post?.result?.finish?.runId===post.result.ticket.id) this.outbox.push(post);
    } catch { this.storageAvailable=false; }
    this.token=token;
  }
  request<T>(path: string, body?: unknown): Promise<T> {
    if(body!==undefined)return this.send<T>(path,body);
    const pending=this.reads.get(path);if(pending)return pending as Promise<T>;
    // Share only overlapping reads. A later status/fresh read always hits the network.
    const work=this.send<T>(path);this.reads.set(path,work);
    const forget=()=>{this.reads.delete(path);};void work.then(forget,forget);
    return work;
  }
  private async send<T>(path: string, body?: unknown): Promise<T> {
    const publicRead=body===undefined && ['/api/leaderboard','/api/challenge'].includes(path);
    const response=await fetch(`${this.base}${path}`,{method:body===undefined?'GET':'POST',headers:{...(publicRead?{}:{Authorization:`Bearer ${this.token}`}),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(12000)});
    const result=await response.json(); if(!response.ok) throw new Error(result.error ?? 'NETWORK_ERROR'); return result as T;
  }
  start(clientId: string, effectSeed: number) { return this.request<RunTicket>('/api/runs/start',{clientId,effectSeed,rulesVersion:COURIER_RULES}); }
  challenge() { return this.request<ScoreEnvironment & {date:string}>('/api/challenge'); }
  verify(finish: FinishedRun) { return this.request<VerifiedScore>('/api/runs/finish',finish); }
  invoice(runId: string,nickname: string) { return this.request<InvoiceView>('/api/payments/invoice',{runId,nickname}); }
  status(id: string) { return this.request<InvoiceView>(`/api/payments/status?invoiceId=${encodeURIComponent(id)}`); }
  simulate(id: string) { return this.request<InvoiceView>('/api/dev/settle',{invoiceId:id}); }
  board(fresh=false) { return this.request<LeaderboardResponse>(`/api/leaderboard${fresh?'?fresh=1':''}`); }
  save() {
    // Keep in-flight invoices across free retries. Only unsubmitted old results
    // are pruned; a pending payment is never displaced by the next run.
    const unused=this.outbox.filter(post=>!post.invoice).slice(0,-5);
    for(const post of unused) this.outbox.splice(this.outbox.indexOf(post),1);
    for(const post of this.outbox.filter(p=>p.invoice?.status==='posted').slice(0,-10))this.outbox.splice(this.outbox.indexOf(post),1);
    const saved=this.outbox.map(post=>post.verified?{...post,result:{...post.result,finish:{...post.result.finish,events:[]}}}:post);
    try { localStorage.setItem(OUTBOX_KEY,JSON.stringify(saved)); } catch { this.storageAvailable=false; }
  }
  remember(result: ScoreResult): SavedPost {
    let post=this.outbox.find(p=>p.result.ticket.id===result.ticket.id);
    if(!post) { post={result};this.outbox.push(post);this.save(); } return post;
  }
}
