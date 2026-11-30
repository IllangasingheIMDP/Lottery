import { isIP } from 'node:net';
import db from '@/lib/db';
import { authResponse, tokenDigest } from '@/lib/auth';

const MAX_BODY_BYTES = 8192;
const WINDOW_SECONDS = 15 * 60;

export async function readAuthInput(request) {
  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json' || !request.body) return null;

  const reader = request.body.getReader();
  const buffer = new Uint8Array(MAX_BODY_BYTES);
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > buffer.length) {
        await reader.cancel();
        return null;
      }
      buffer.set(value, length);
      length += value.length;
    }
    const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, length)));
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export function normalizeEmail(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email)
    ? email
    : null;
}

async function countAttempt(action, scope, value, windowStart) {
  const key = tokenDigest(`${action}\0${scope}\0${value}`);
  const { rows: [bucket] } = await db.query(
    `INSERT INTO lottery.auth_rate_limits AS limits (bucket_key, window_start, attempts) VALUES ($1, $2, 1)
     ON CONFLICT (bucket_key, window_start) DO UPDATE SET attempts = limits.attempts + 1
     RETURNING attempts`,
    [key, windowStart],
  );
  return bucket.attempts;
}

const budgets = {
  login: { global: 300, ip: 40, account: 15 },
  forgot: { global: 75, ip: 15, account: 3 },
  reset: { global: 100, ip: 20, account: 5 },
};

export async function rateLimitAuth(request, action, account) {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - (now % WINDOW_SECONDS);
  const limits = budgets[action];
  const clientIpHeader = process.env.AUTH_CLIENT_IP_HEADER;
  const ip = clientIpHeader && request.headers.get(clientIpHeader)?.trim();
  const limited = await countAttempt(action, 'global', '', windowStart) > limits.global
    || (ip && isIP(ip) && await countAttempt(action, 'ip', ip, windowStart) > limits.ip)
    || (account && await countAttempt(action, 'account', account, windowStart) > limits.account);
  if (!limited) return null;

  const response = authResponse({ error: 'Too many attempts. Try again shortly.' }, 429);
  response.headers.set('Retry-After', String(windowStart + WINDOW_SECONDS - now));
  return response;
}
