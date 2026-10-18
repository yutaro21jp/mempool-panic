import { COURIER_RULES } from '../core/courier.js';
import type { JumpEvent } from '../core/runner.js';

export const SCORE_PRICE_SATS = 21;
export const MAX_VERIFIED_MS = 60 * 60 * 1000;
export const MAX_EVENTS = 20000;
export function runContext(date = new Date().toISOString().slice(0, 10)) {
  return { date, rulesVersion: COURIER_RULES };
}
export interface ScoreEnvironment { paymentMode: 'mock'|'wos'|'disabled'; local?:boolean }
export interface RunTicket { id: string; date: string; rulesVersion: string; effectSeed: number; startedAt: number; paymentMode?: ScoreEnvironment['paymentMode']; local?:boolean }
export interface FinishedRun { runId: string; endAtMs: number; events: JumpEvent[] }
export interface VerifiedScore { runId: string; date: string; score: number; delivered: number; bonus: number; endAtMs: number; rulesVersion: string }
export interface InvoiceView {
  id: string; runId: string; nickname: string; amountSats: number;
  status: 'creating' | 'pending' | 'expired' | 'posted' | 'failed';
  mock: boolean; bolt11?: string; expiresAt: number; rank?: number;
}
export interface LeaderboardEntry { rank: number; nickname: string; score: number; postedAt: number; runId: string }
export interface LeaderboardResponse { entries:LeaderboardEntry[]; environment?:ScoreEnvironment }
export interface ScoreResult { ticket: RunTicket; finish: FinishedRun; score: number }
