export type SqlValue = string | number | null;
export const RUN_CLEANUP_BATCH = 512;
export interface Statement {
  bind(...values: SqlValue[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta?: { changes?: number } }>;
}
export interface Database { prepare(sql: string): Statement; batch(statements: Statement[]): Promise<unknown> }
export interface RunRow {
  id: string; owner_hash: string; client_id: string; date: string; rules: string; seed: number;
  started_at: number; status: string; finish_hash: string | null;
  end_ms: number | null; score: number | null; delivered: number | null; bonus: number | null;
}
export interface InvoiceRow {
  id: string; run_id: string; nickname: string; amount: number; mode: string;
  status: 'creating' | 'pending' | 'expired' | 'posted' | 'failed';
  provider_id: string | null; bolt11: string | null; data_json: string | null;
  created_at: number; expires_at: number; paid_at: number | null; last_checked_at: number;
}
export class Store {
  constructor(readonly db: Database) {}
  one<T>(sql: string, ...values: SqlValue[]) { return this.db.prepare(sql).bind(...values).first<T>(); }
  all<T>(sql: string, ...values: SqlValue[]) { return this.db.prepare(sql).bind(...values).all<T>().then(r=>r.results); }
  write(sql: string, ...values: SqlValue[]) { return this.db.prepare(sql).bind(...values).run(); }
  // Payment/status reads need the verified totals, not the stored replay log.
  run(id: string) { return this.one<RunRow>('SELECT id,owner_hash,client_id,date,rules,seed,started_at,status,finish_hash,end_ms,score,delivered,bonus FROM runs WHERE id=?', id); }
  invoice(id: string) { return this.one<InvoiceRow>('SELECT * FROM invoices WHERE id=?', id); }
  async publish(invoice: InvoiceRow, now: number) {
    // One transaction: confirmed payment and its entry are committed together.
    await this.db.batch([
      this.db.prepare("UPDATE invoices SET status='posted', paid_at=COALESCE(paid_at,?) WHERE id=? AND provider_id IS NOT NULL").bind(now, invoice.id),
      this.db.prepare("INSERT INTO leaderboard_entries(run_id,invoice_id,date,rules,nickname,score,posted_at) SELECT r.id,i.id,r.date,r.rules,i.nickname,r.score,i.paid_at FROM runs r JOIN invoices i ON i.run_id=r.id WHERE i.id=? AND i.status='posted' AND r.status='verified' ON CONFLICT DO NOTHING").bind(invoice.id),
    ]);
  }
  async rate(key: string, now: number, limit: number) {
    const row = await this.one<{ count: number }>('INSERT INTO rate_limits(key,count,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=rate_limits.count+1 WHERE rate_limits.count<? RETURNING count', key, now+120000, limit);
    return row!==null && row.count<=limit;
  }
  async pruneStartedRuns(cutoff:number) {
    const eligible="status='started' AND started_at<? AND NOT EXISTS(SELECT 1 FROM invoices WHERE run_id=runs.id) AND NOT EXISTS(SELECT 1 FROM leaderboard_entries WHERE run_id=runs.id)";
    const result=await this.write(`DELETE FROM runs WHERE id IN(SELECT id FROM runs WHERE ${eligible} ORDER BY started_at,id LIMIT ${RUN_CLEANUP_BATCH}) AND ${eligible}`,cutoff,cutoff);
    return result.meta?.changes ?? 0;
  }
}
