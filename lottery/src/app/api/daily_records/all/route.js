// src/app/api/auth/login/route.js
import { requireAccess } from '@/lib/auth';
import db from '@/lib/db';

export async function GET(req) {
  // 1) auth guard
  const auth = await requireAccess(req);
  if (auth.error) {
    return new Response(
      JSON.stringify({ error: auth.error }),
      { status: auth.status }
    );
  }

  const { searchParams } = new URL(req.url);
  const date = searchParams.get('date');
  try {
    //console.log(date);
    const { rows: records } = await db.query('SELECT * FROM lottery.daily_records WHERE date = $1', [date]);
    return new Response(JSON.stringify(records), { status: 200 });
  } catch (error) {
    console.error('GET /api/daily_records error:', error);
    return new Response(
      JSON.stringify({ error: 'Server error' }),
      { status: 500 }
    );
  }
}
