import { after } from 'next/server';
import { authResponse, isSameOrigin, logAuthError } from '@/lib/auth';
import { normalizeEmail, rateLimitAuth, readAuthInput } from '@/lib/auth-input';
import { recoveryConfigured, sendResetLink } from '@/lib/password-reset';

export async function POST(request) {
  if (!isSameOrigin(request)) return authResponse({ error: 'Access denied' }, 403);

  const email = normalizeEmail((await readAuthInput(request))?.email);
  if (!email) return authResponse({ error: 'Enter a valid email' }, 400);
  if (!recoveryConfigured()) return authResponse({ error: 'Password recovery temporarily unavailable' }, 503);

  try {
    const limited = await rateLimitAuth(request, 'forgot', email);
    if (limited) return limited;

    after(async () => {
      try {
        await sendResetLink(email);
      } catch (error) {
        logAuthError('recovery email', error);
      }
    });
    return authResponse({ message: 'If the account is eligible, a reset link will be sent.' }, 202);
  } catch (error) {
    logAuthError('recovery request', error);
    return authResponse({ error: 'Password recovery temporarily unavailable' }, 503);
  }
}
