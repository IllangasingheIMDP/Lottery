-- Admin templates for the existing Lottery database. Run only the operation you need.
-- Use the account's verified mailbox. There is no public account creation.

-- Create an account. Generate an Argon2id hash with scripts/hash-password.mjs.
-- If your users table uses `name` instead of `username`, change the column accordingly.
-- INSERT INTO users (gmail, username, password, access_level)
-- VALUES ('operator@example.com', 'Operator', '<generated Argon2id hash>', 'read');

-- Grant write access or reduce an account to read-only.
-- UPDATE users SET access_level = 'read_write' WHERE gmail = 'operator@example.com';
-- UPDATE users SET access_level = 'read' WHERE gmail = 'operator@example.com';

-- Disable an account and invalidate all its sessions and reset links.
-- UPDATE users SET access_level = 'disabled', session_version = session_version + 1
-- WHERE gmail = 'operator@example.com';

-- Set a new password administratively and invalidate existing sessions and reset links.
-- UPDATE users SET password = '<generated Argon2id hash>', session_version = session_version + 1
-- WHERE gmail = 'operator@example.com';
