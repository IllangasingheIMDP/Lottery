import { authResponse, requireAccess } from '@/lib/auth';
import { isDrawDate, todayInColombo } from '@/lib/draw-results.mjs';
import { getOfficialSuggestions } from '@/lib/official-results.mjs';

export const runtime = 'nodejs';
export const maxDuration = 45;

export async function POST(request) {
  const access = await requireAccess(request);
  if (access.error) return authResponse({ error: access.error }, access.status);

  const body = await request.json().catch(() => null);
  const date = body?.date;
  if (!isDrawDate(date) || date > todayInColombo()) {
    return authResponse({ error: 'Choose a draw date on or before today in Sri Lanka.' }, 400);
  }

  return authResponse(await getOfficialSuggestions(date));
}
