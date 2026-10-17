PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS runs (
 id TEXT PRIMARY KEY, owner_hash TEXT NOT NULL, client_id TEXT NOT NULL,
 date TEXT NOT NULL, rules TEXT NOT NULL, seed INTEGER NOT NULL, started_at INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'started' CHECK(status IN ('started','verified')),
 finish_hash TEXT, events_json TEXT, end_ms INTEGER, score INTEGER, delivered INTEGER, bonus INTEGER,
 UNIQUE(owner_hash, client_id)
);
CREATE TABLE IF NOT EXISTS invoices (
 id TEXT PRIMARY KEY, run_id TEXT NOT NULL UNIQUE REFERENCES runs(id), nickname TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(amount = 21), mode TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('creating','pending','expired','posted','failed')),
 provider_id TEXT UNIQUE, bolt11 TEXT, data_json TEXT, created_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL, paid_at INTEGER
);
CREATE TABLE IF NOT EXISTS leaderboard_entries (
 run_id TEXT PRIMARY KEY REFERENCES runs(id), invoice_id TEXT NOT NULL UNIQUE REFERENCES invoices(id),
 date TEXT NOT NULL, rules TEXT NOT NULL, nickname TEXT NOT NULL, score INTEGER NOT NULL,
 posted_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS leaderboard_daily ON leaderboard_entries(date,rules,score DESC,posted_at,run_id);
CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS mock_settlements (provider_id TEXT PRIMARY KEY);
