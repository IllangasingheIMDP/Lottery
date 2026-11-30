import db from '@/lib/db';
import { authResponse, logAuthError, requireAccess } from '@/lib/auth';

export async function GET(request) {
  const auth = await requireAccess(request);
  if (auth.error) return authResponse({ error: auth.error }, auth.status);

  try {
    const { rows: [profile] } = await db.query('SELECT username FROM lottery.users WHERE id = $1', [auth.user.id]);
    if (!profile) return authResponse({ error: 'Sign in required' }, 401);
    return authResponse({ username: profile.username || auth.user.email, canWrite: auth.user.canWrite });
  } catch (error) {
    logAuthError('profile lookup', error);
    return authResponse({ error: 'Profile temporarily unavailable' }, 503);
  }
}
