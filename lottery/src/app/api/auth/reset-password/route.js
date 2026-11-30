import { after } from 'next/server';
import { authResponse, isSameOrigin, logAuthError, validToken } from '@/lib/auth';
import { rateLimitAuth, readAuthInput } from '@/lib/auth-input';
import { findResetAccount, resetPassword, sendResetConfirmation } from '@/lib/password-reset';
import { newPasswordAllowed, PASSWORD_REQUIREMENTS } from '@/lib/passwords.mjs';

export async function POST(request) {
  if (!isSameOrigin(request)) return authResponse({ error: 'Access denied' }, 403);

  const body = await readAuthInput(request);
  if (!validToken(body?.token)) return authResponse({ error: 'This reset link is invalid or expired.' }, 400);
  if (!newPasswordAllowed(body.password)) return authResponse({ error: PASSWORD_REQUIREMENTS }, 400);

  try {
    const limited = await rateLimitAuth(request, 'reset', body.token);
    if (limited) return limited;

    const userId = await findResetAccount(body.token);
    const email = userId === null ? null : await resetPassword(userId, body.token, body.password);
    if (!email) return authResponse({ error: 'This reset link is invalid or expired.' }, 400);

    after(async () => {
      try {
        await sendResetConfirmation(email);
      } catch (error) {
        logAuthError('password change notification', error);
      }
    });
    return authResponse({ message: 'Password changed. Sign in with your new password.' });
  } catch (error) {
    logAuthError('password reset', error);
    return authResponse({ error: 'Password recovery temporarily unavailable' }, 503);
  }
}
