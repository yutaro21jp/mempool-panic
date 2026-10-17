CREATE TABLE IF NOT EXISTS runs (
 id TEXT PRIMARY KEY, owner_hash TEXT NOT NULL, client_id TEXT NOT NULL,
 date TEXT NOT NULL, rules TEXT NOT NULL, seed BIGINT NOT NULL, started_at BIGINT NOT NULL,
 status TEXT NOT NULL DEFAULT 'started' CHECK(status IN ('started','verified')),
 finish_hash TEXT, events_json TEXT, end_ms BIGINT, score INTEGER, delivered INTEGER, bonus INTEGER,
 UNIQUE(owner_hash,client_id)
);
CREATE TABLE IF NOT EXISTS invoices (
 id TEXT PRIMARY KEY, run_id TEXT NOT NULL UNIQUE REFERENCES runs(id), nickname TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(amount=21), mode TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('creating','pending','expired','posted','failed')),
 provider_id TEXT UNIQUE, bolt11 TEXT, data_json TEXT, created_at BIGINT NOT NULL,
 expires_at BIGINT NOT NULL, paid_at BIGINT, last_checked_at BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS invoice_reconciliation ON invoices(status,last_checked_at,created_at);
CREATE TABLE IF NOT EXISTS leaderboard_entries (
 run_id TEXT PRIMARY KEY REFERENCES runs(id), invoice_id TEXT NOT NULL UNIQUE REFERENCES invoices(id),
 date TEXT NOT NULL, rules TEXT NOT NULL, nickname TEXT NOT NULL, score INTEGER NOT NULL,
 posted_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS leaderboard_all_time ON leaderboard_entries(score DESC,posted_at,run_id);
CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY,count INTEGER NOT NULL,expires_at BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS maintenance_jobs (job TEXT PRIMARY KEY,lease_until BIGINT NOT NULL);

CREATE OR REPLACE FUNCTION keep_leaderboard_entry() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'Published leaderboard entries cannot be changed or deleted';
END;
$$;
CREATE TRIGGER leaderboard_entry_immutable BEFORE UPDATE OR DELETE ON leaderboard_entries
 FOR EACH ROW EXECUTE FUNCTION keep_leaderboard_entry();
