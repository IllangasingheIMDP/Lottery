-- Run periodically once the PostgreSQL auth tables are in use.
DELETE FROM lottery.auth_sessions WHERE expires_at <= now();
DELETE FROM lottery.password_reset_tokens WHERE expires_at <= now();
DELETE FROM lottery.auth_rate_limits WHERE window_start < extract(epoch FROM now())::bigint - 86400;
