-- MySQL 8. Run once in the existing Lottery database before deploying the app.
-- The users table must be InnoDB and have an integer primary key named id.
-- Read the ID type from the existing table so foreign keys also work with UNSIGNED IDs.
SET @lottery_user_id_type = (
  SELECT COLUMN_TYPE
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'id'
    AND DATA_TYPE IN ('tinyint', 'smallint', 'mediumint', 'int', 'bigint')
);

SET @lottery_ddl = CONCAT(
  'CREATE TABLE IF NOT EXISTS auth_sessions (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id ', @lottery_user_id_type, ' NOT NULL,
    session_version BIGINT UNSIGNED NOT NULL,
    token_hash BINARY(32) NOT NULL UNIQUE,
    previous_hash BINARY(32) NULL UNIQUE, 
    previous_until DATETIME NULL,
    rotation_nonce BINARY(32) NULL,
    refresh_after DATETIME NOT NULL,
    expires_at DATETIME NOT NULL,
    INDEX auth_sessions_expiry (expires_at),
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB'
);
PREPARE lottery_statement FROM @lottery_ddl;
EXECUTE lottery_statement;
DEALLOCATE PREPARE lottery_statement;

SET @lottery_ddl = CONCAT(
  'CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token_hash BINARY(32) NOT NULL PRIMARY KEY,
    user_id ', @lottery_user_id_type, ' NOT NULL,
    session_version BIGINT UNSIGNED NOT NULL,
    expires_at DATETIME NOT NULL,
    INDEX password_reset_expiry (expires_at),
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB'
);
PREPARE lottery_statement FROM @lottery_ddl;
EXECUTE lottery_statement;
DEALLOCATE PREPARE lottery_statement;

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  bucket_key BINARY(32) NOT NULL,
  window_start BIGINT UNSIGNED NOT NULL,
  attempts INT UNSIGNED NOT NULL,
  PRIMARY KEY (bucket_key, window_start),
  INDEX auth_rate_limits_expiry (window_start)
) ENGINE=InnoDB;

ALTER TABLE users
  ADD COLUMN access_level ENUM('disabled', 'read', 'read_write') NOT NULL DEFAULT 'disabled',
  ADD COLUMN session_version BIGINT UNSIGNED NOT NULL DEFAULT 0,
  MODIFY COLUMN password VARCHAR(255) NOT NULL;

UPDATE users
SET access_level = 'read_write'
WHERE gmail = 'samarakoonkumara@gmail.com';

-- Verify that this returns one existing account with read_write before deployment.
SELECT id, gmail, access_level FROM users WHERE gmail = 'samarakoonkumara@gmail.com';
