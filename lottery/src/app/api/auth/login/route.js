import db from '@/lib/db';
import {
  SESSION_COOKIE, authResponse, clearSessionCookies, isSameOrigin, logAuthError, setSessionCookie, startSession,
} from '@/lib/auth';
import { normalizeEmail, rateLimitAuth, readAuthInput } from '@/lib/auth-input';
import { verifyPassword } from '@/lib/passwords.mjs';

export async function POST(request) {
  if (!isSameOrigin(request)) return authResponse({ error: 'Access denied' }, 403);

  const body = await readAuthInput(request);
  const email = normalizeEmail(body?.gmail);
  const password = body?.password;
  if (!email || typeof password !== 'string' || !password || Buffer.byteLength(password) > 4096) {
    return authResponse({ error: 'Enter a valid email and password' }, 400);
  }

  try {
    const limited = await rateLimitAuth(request, 'login', email);
    if (limited) return limited;

    const { rows: [user] } = await db.query(
      `SELECT id, password, session_version FROM lottery.users
        WHERE lower(gmail) = $1 AND access_level IN ('read', 'read_write')`,
      [email],
    );
    const match = await verifyPassword(password, user?.password);
    if (!user || !match) return authResponse({ error: 'Invalid credentials' }, 401);

    const token = await startSession(user, request.cookies.get(SESSION_COOKIE)?.value);
    if (!token) return authResponse({ error: 'Invalid credentials' }, 401);

    const response = authResponse({ message: 'Login successful' });
    clearSessionCookies(response);
    setSessionCookie(response, token);
    return response;
  } catch (error) {
    logAuthError('login', error);
    return authResponse({ error: 'Sign-in temporarily unavailable' }, 503);
  }
}
