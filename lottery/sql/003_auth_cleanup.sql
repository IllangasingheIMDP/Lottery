-- Run periodically in the Lottery database to remove expired authentication data.
DELETE FROM auth_sessions WHERE expires_at <= UTC_TIMESTAMP();
DELETE FROM password_reset_tokens WHERE expires_at <= UTC_TIMESTAMP();
DELETE FROM auth_rate_limits WHERE window_start < UNIX_TIMESTAMP() - 86400;
