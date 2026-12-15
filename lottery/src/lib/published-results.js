import { unstable_cache } from 'next/cache';
import db from '@/lib/db';
import { defaultPublishingDate, isDrawDate, parseDrawNumber, todayInColombo } from '@/lib/draw-results.mjs';

const PUBLIC_RESULTS_TTL_SECONDS = 2 * 60 * 60;
export const PUBLIC_RESULTS_CACHE_TAG = 'public-draw-results';

const cacheDailyResults = unstable_cache(async (date) => {
  const view = await listPublishedResults({ date, drawNumber: null });
  return { view, expiresAt: Date.now() + PUBLIC_RESULTS_TTL_SECONDS * 1000 };
}, ['public-daily-draw-results'], {
  revalidate: PUBLIC_RESULTS_TTL_SECONDS,
  tags: [PUBLIC_RESULTS_CACHE_TAG],
});

async function getPublicResults(date) {
  const cached = await cacheDailyResults(date);
  // Next can serve stale entries while revalidating. Read fresh results once the two hours are up.
  return Date.now() < cached.expiresAt ? cached.view : listPublishedResults({ date, drawNumber: null });
}

export async function getResultsView({ date: rawDate, draw: rawDraw }, { publishing = false, now = new Date() } = {}) {
  const date = isDrawDate(rawDate) ? rawDate : null;
  const drawNumber = publishing ? parseDrawNumber(rawDraw) : null;
  if ((rawDate && !date) || (publishing && rawDraw && !drawNumber)) {
    return { date, filterDate: date, drawNumber, error: 'invalidFilters' };
  }

  const today = todayInColombo(now);
  try {
    const view = publishing
      ? await listPublishedResults({ date: date ?? (drawNumber ? null : defaultPublishingDate(now)), drawNumber })
      : await getPublicResults(date);
    return { ...view, date: view.date ?? (drawNumber ? null : today), filterDate: date, drawNumber };
  } catch (error) {
    console.error('Loading draw results failed', error.code ?? error.name);
    return { date, drawNumber, filterDate: date, error: 'unavailable' };
  }
}

async function listPublishedResults({ date, drawNumber }) {
  const { rows } = await db.query(
    `WITH selected AS (
       SELECT COALESCE($1::date, CASE WHEN $2::integer IS NULL
         THEN (SELECT MAX(draw_date) FROM lottery.draw_results) END) AS draw_date
     )
     SELECT selected.draw_date AS selected_date,
            result.board, result.lottery_key, result.draw_number, result.draw_date, result.details
       FROM selected
       LEFT JOIN lottery.draw_results result
         ON (selected.draw_date IS NULL OR result.draw_date = selected.draw_date)
        AND ($2 IS NULL OR result.draw_number = $2)
      ORDER BY result.draw_date DESC, result.board, result.lottery_key, result.draw_number DESC`,
    [date, drawNumber],
  );

  return {
    date: rows[0].selected_date,
    results: rows.filter((row) => row.lottery_key).map(({ board, lottery_key, draw_number, draw_date, details }) => ({
      board, lottery_key, draw_number, draw_date, details,
    })),
  };
}

export async function publishResult(result, userId) {
  const identity = [result.board, result.lottery_key, result.draw_number];
  const details = JSON.stringify(result.details);
  const { rowCount } = await db.query(
    `INSERT INTO lottery.draw_results (board, lottery_key, draw_number, draw_date, details, published_by)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6)
     ON CONFLICT (board, lottery_key, draw_number) DO NOTHING`,
    [...identity, result.draw_date, details, userId],
  );
  if (rowCount) return 'created';

  const { rows: [existing] } = await db.query(
    `SELECT draw_date = $4::date AND details = $5::jsonb AS matches
       FROM lottery.draw_results WHERE board = $1 AND lottery_key = $2 AND draw_number = $3`,
    [...identity, result.draw_date, details],
  );
  return existing?.matches ? 'published' : 'conflict';
}
