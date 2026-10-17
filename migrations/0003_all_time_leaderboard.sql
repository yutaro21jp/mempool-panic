CREATE INDEX IF NOT EXISTS leaderboard_all_time ON leaderboard_entries(score DESC,posted_at,run_id);
