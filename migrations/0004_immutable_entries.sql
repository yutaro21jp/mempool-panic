CREATE TRIGGER IF NOT EXISTS leaderboard_no_update BEFORE UPDATE ON leaderboard_entries
BEGIN SELECT RAISE(ABORT,'Published leaderboard entries cannot be changed'); END;
CREATE TRIGGER IF NOT EXISTS leaderboard_no_delete BEFORE DELETE ON leaderboard_entries
BEGIN SELECT RAISE(ABORT,'Published leaderboard entries cannot be deleted'); END;
