import { SESSION_COOKIE, authResponse, isSameOrigin, logAuthError, refreshSession, setSessionCookie } from '@/lib/auth';

export async function POST(request) {
  if (!isSameOrigin(request)) return authResponse({ error: 'Access denied' }, 403);

  try {
    const session = await refreshSession(request.cookies.get(SESSION_COOKIE)?.value);
    if (!session) return authResponse({ error: 'Sign in required' }, 401);

    const response = authResponse({ canWrite: session.canWrite });
    if (session.token) setSessionCookie(response, session.token, session.maxAge);
    return response;
  } catch (error) {
    logAuthError('session refresh', error);
    return authResponse({ error: 'Session refresh temporarily unavailable' }, 503);
  }
}
