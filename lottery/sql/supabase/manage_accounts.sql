-- Admin templates. Run the operation you need in the Supabase SQL Editor after auth.sql.
-- Provision an account using its verified mailbox and an Argon2id hash from scripts/hash-password.mjs.
-- INSERT INTO lottery.users (gmail, username, password, access_level)
-- VALUES ('operator@example.com', 'Operator', '<generated Argon2id hash>', 'read');

-- UPDATE lottery.users SET access_level = 'read_write' WHERE lower(gmail) = 'operator@example.com';
-- UPDATE lottery.users SET access_level = 'read' WHERE lower(gmail) = 'operator@example.com';

-- Disable an account and invalidate its sessions and reset links.
-- UPDATE lottery.users SET access_level = 'disabled', session_version = session_version + 1
-- WHERE lower(gmail) = 'operator@example.com';

-- Set a new password administratively and invalidate its sessions and reset links.
-- UPDATE lottery.users SET password = '<generated Argon2id hash>', session_version = session_version + 1
-- WHERE lower(gmail) = 'operator@example.com';
