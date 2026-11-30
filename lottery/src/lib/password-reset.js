import nodemailer from 'nodemailer';
import db from '@/lib/db';
import { appOrigin, randomToken, tokenDigest } from '@/lib/auth';
import { normalizeEmail } from '@/lib/auth-input';
import { hashPassword } from '@/lib/passwords.mjs';

const RESET_MINUTES = 20;

export function recoveryConfigured() {
  return Boolean(appOrigin() && normalizeEmail(process.env.EMAIL_USER) && process.env.EMAIL_PASS);
}

function sendMail(email, subject, text) {
  const sender = process.env.EMAIL_USER;
  const transport = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: sender, pass: process.env.EMAIL_PASS },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return transport.sendMail({
    from: { name: 'Lottery Management System', address: sender },
    to: { address: email },
    subject,
    text,
  });
}

export async function sendResetLink(email) {
  const { rows: [user] } = await db.query(
    `SELECT id, gmail, session_version FROM lottery.users
      WHERE lower(gmail) = $1 AND access_level IN ('read', 'read_write')`,
    [email],
  );
  if (!user || normalizeEmail(user.gmail) !== email) return;

  const token = randomToken();
  const digest = tokenDigest(token);
  const { rowCount } = await db.query(
    `INSERT INTO lottery.password_reset_tokens (token_hash, user_id, session_version, expires_at)
     SELECT $1, id, session_version, now() + $2::int * interval '1 minute'
       FROM lottery.users
      WHERE id = $3 AND session_version = $4 AND gmail = $5 AND access_level IN ('read', 'read_write')`,
    [digest, RESET_MINUTES, user.id, user.session_version, user.gmail],
  );
  if (!rowCount) return;

  const url = new URL('/reset-password', appOrigin());
  url.hash = token;
  try {
    await sendMail(email, 'Reset your Lottery password',
      `Use this link within ${RESET_MINUTES} minutes to set a new password:\n\n${url}\n\nIf you did not request a reset, you can ignore this email.`);
  } catch (error) {
    await db.query('DELETE FROM lottery.password_reset_tokens WHERE token_hash = $1', [digest]);
    throw error;
  }
}

export async function findResetAccount(token) {
  const { rows: [reset] } = await db.query(
    `SELECT t.user_id FROM lottery.password_reset_tokens t
       JOIN lottery.users u ON u.id = t.user_id AND u.session_version = t.session_version
      WHERE t.token_hash = $1 AND t.expires_at > now()
        AND u.access_level IN ('read', 'read_write')`,
    [tokenDigest(token)],
  );
  return reset?.user_id ?? null;
}

export async function resetPassword(userId, token, password) {
  const passwordHash = await hashPassword(password);
  const connection = await db.connect();
  try {
    await connection.query('BEGIN');
    // Lock the account first so two different valid links cannot both change its password.
    const { rows: [user] } = await connection.query(
      `SELECT gmail, session_version FROM lottery.users
        WHERE id = $1 AND access_level IN ('read', 'read_write') FOR UPDATE`,
      [userId],
    );
    if (!user) {
      await connection.query('ROLLBACK');
      return null;
    }

    const { rowCount } = await connection.query(
      `DELETE FROM lottery.password_reset_tokens
        WHERE token_hash = $1 AND user_id = $2 AND session_version = $3 AND expires_at > now()`,
      [tokenDigest(token), userId, user.session_version],
    );
    if (!rowCount) {
      await connection.query('ROLLBACK');
      return null;
    }

    await connection.query('UPDATE lottery.users SET password = $1, session_version = session_version + 1 WHERE id = $2',
      [passwordHash, userId]);
    await connection.query('DELETE FROM lottery.password_reset_tokens WHERE user_id = $1', [userId]);
    await connection.query('DELETE FROM lottery.auth_sessions WHERE user_id = $1', [userId]);
    await connection.query('COMMIT');
    return user.gmail;
  } catch (error) {
    await connection.query('ROLLBACK');
    throw error;
  } finally {
    connection.release();
  }
}

export function sendResetConfirmation(email) {
  const recipient = normalizeEmail(email);
  if (!recoveryConfigured() || !recipient) return;
  return sendMail(recipient, 'Your Lottery password changed',
    'Your password was changed and your previous sessions were signed out. If you did not make this change, contact the site administrator.');
}
