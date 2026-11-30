import { createHash, createHmac, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import db from '@/lib/db';

const SESSION_DAYS = 180;
const ROTATION_HOURS = 24;
const ROTATION_GRACE_MINUTES = 10;
const SESSION_SECONDS = SESSION_DAYS * 86400;
const secure = process.env.NODE_ENV === 'production';
export const SESSION_COOKIE = secure ? '__Host-session' : 'lottery-session';
const cookieOptions = { httpOnly: true, secure, sameSite: 'lax', path: '/' };
const noStore = { 'Cache-Control': 'private, no-store' };

export const randomToken = () => randomBytes(32).toString('base64url');
export const tokenDigest = (value) => createHash('sha256').update(value).digest();
export const validToken = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);

export function authResponse(body, status = 200) {
  return body === null
    ? new NextResponse(null, { status, headers: noStore })
    : NextResponse.json(body, { status, headers: noStore });
}

export function setSessionCookie(response, token, maxAge = SESSION_SECONDS) {
  response.cookies.set(SESSION_COOKIE, token, { ...cookieOptions, maxAge });
}

export function clearSessionCookies(response) {
  setSessionCookie(response, '', 0);
  response.cookies.set('token', '', { ...cookieOptions, maxAge: 0 });
}

export function appOrigin() {
  const configured = process.env.APP_ORIGIN || (secure ? undefined : 'http://localhost:3000');
  try {
    const url = new URL(configured);
    if (url.username || url.password || (secure ? url.protocol !== 'https:' : !['http:', 'https:'].includes(url.protocol))) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

export function isSameOrigin(request) {
  const origin = appOrigin();
  return origin !== null && request.headers.get('origin') === origin;
}

export async function readSession(token) {
  if (!validToken(token)) return null;

  const digest = tokenDigest(token);
  const { rows } = await db.query(
    `SELECT s.id, u.id AS user_id, u.gmail, u.access_level,
            (s.token_hash = $1) AS is_current, s.rotation_nonce,
            (s.refresh_after <= now()) AS needs_refresh,
            FLOOR(EXTRACT(EPOCH FROM s.expires_at - now()))::integer AS cookie_age
       FROM lottery.auth_sessions s
       JOIN lottery.users u ON u.id = s.user_id AND u.session_version = s.session_version
      WHERE (s.token_hash = $1 OR (s.previous_hash = $1 AND s.previous_until > now()))
        AND s.expires_at > now()
        AND u.access_level IN ('read', 'read_write')
      LIMIT 1`,
    [digest],
  );
  return rows[0] ?? null;
}

export async function startSession(user, previousToken) {
  const token = randomToken();
  const { rowCount } = await db.query(
    `INSERT INTO lottery.auth_sessions (user_id, session_version, token_hash, refresh_after, expires_at)
     SELECT id, session_version, $1, now() + $2::int * interval '1 hour',
            now() + $3::int * interval '24 hours'
       FROM lottery.users
      WHERE id = $4 AND session_version = $5 AND access_level IN ('read', 'read_write')`,
    [tokenDigest(token), ROTATION_HOURS, SESSION_DAYS, user.id, user.session_version],
  );
  if (!rowCount) return null;
  await endSession(previousToken);
  return token;
}

function rotatedToken(token, nonce) {
  return createHmac('sha256', nonce).update(token).digest('base64url');
}

export async function refreshSession(token) {
  const session = await readSession(token);
  if (!session) return null;
  const canWrite = session.access_level === 'read_write';
  if (!session.is_current) {
    // An overlapping request can recover the same successor during the grace period.
    return { canWrite, token: rotatedToken(token, session.rotation_nonce), maxAge: session.cookie_age };
  }
  if (!session.needs_refresh) return { canWrite };

  const nonce = randomBytes(32);
  const nextToken = rotatedToken(token, nonce);
  const digest = tokenDigest(token);
  const { rowCount } = await db.query(
    `UPDATE lottery.auth_sessions
        SET previous_hash = $1, previous_until = now() + $2::int * interval '1 minute',
            token_hash = $3, rotation_nonce = $4,
            refresh_after = now() + $5::int * interval '1 hour',
            expires_at = now() + $6::int * interval '24 hours'
      WHERE id = $7 AND token_hash = $1 AND expires_at > now()`,
    [digest, ROTATION_GRACE_MINUTES, tokenDigest(nextToken), nonce,
      ROTATION_HOURS, SESSION_DAYS, session.id],
  );
  if (rowCount) return { canWrite, token: nextToken, maxAge: SESSION_SECONDS };

  const updated = await readSession(token);
  return updated && !updated.is_current
    ? { canWrite: updated.access_level === 'read_write', token: rotatedToken(token, updated.rotation_nonce), maxAge: updated.cookie_age }
    : null;
}

export async function endSession(token) {
  if (!validToken(token)) return;
  const digest = tokenDigest(token);
  await db.query(
    `DELETE FROM lottery.auth_sessions
      WHERE token_hash = $1 OR (previous_hash = $1 AND previous_until > now())`,
    [digest],
  );
}

export async function requireAccess(request) {
  const write = request.method !== 'GET' && request.method !== 'HEAD';
  try {
    const session = await readSession(request.cookies.get(SESSION_COOKIE)?.value);
    if (!session) return { error: 'Sign in required', status: 401 };
    if (write && (session.access_level !== 'read_write' || !isSameOrigin(request))) {
      return { error: 'Access denied', status: 403 };
    }
    return { user: { id: session.user_id, email: session.gmail, canWrite: session.access_level === 'read_write' } };
  } catch (error) {
    logAuthError('session lookup', error);
    return { error: 'Authentication temporarily unavailable', status: 503 };
  }
}

export function logAuthError(operation, error) {
  console.error(`Auth ${operation} failed`, error.code ?? error.name);
}
