CREATE INDEX IF NOT EXISTS runs_started_expiry ON runs(started_at,id) WHERE status='started';
