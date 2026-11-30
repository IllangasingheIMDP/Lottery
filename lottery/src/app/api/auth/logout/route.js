import { SESSION_COOKIE, authResponse, clearSessionCookies, endSession, isSameOrigin, logAuthError } from '@/lib/auth';

export async function POST(request) {
  if (!isSameOrigin(request)) return authResponse({ error: 'Access denied' }, 403);

  try {
    await endSession(request.cookies.get(SESSION_COOKIE)?.value);
    const response = authResponse(null, 204);
    clearSessionCookies(response);
    return response;
  } catch (error) {
    logAuthError('logout', error);
    return authResponse({ error: 'Sign-out temporarily unavailable' }, 503);
  }
}
