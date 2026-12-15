import { authResponse, requireAccess } from '@/lib/auth';
import { validateDrawResult } from '@/lib/draw-results.mjs';
import { publishResult } from '@/lib/published-results';

export async function POST(request) {
  const access = await requireAccess(request);
  if (access.error) return authResponse({ error: access.error }, access.status);

  let input;
  try {
    input = await request.json();
  } catch {
    return authResponse({ error: 'Enter a valid draw result.' }, 400);
  }

  const { result, error } = validateDrawResult(input);
  if (error) return authResponse({ error }, 400);

  try {
    const status = await publishResult(result, access.user.id);
    if (status === 'conflict') {
      return authResponse({ error: 'A different result is already published for this lottery and draw number.' }, 409);
    }
    return authResponse({ draw_number: result.draw_number }, status === 'created' ? 201 : 200);
  } catch (error) {
    console.error('Publishing draw result failed', error.code ?? error.name);
    return authResponse({ error: 'Results could not be published. Try again.' }, 503);
  }
}
