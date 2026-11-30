// src/app/api/auth/login/route.js
import { requireAccess } from '@/lib/auth';
import db from '@/lib/db';

export async function POST(req) {
  // 1) auth guard
  const auth = await requireAccess(req);
  if (auth.error) {
    return new Response(
      JSON.stringify({ error: auth.error }),
      { status: auth.status }
    );
  }

  // 2) parse body
  const { shopId, date } = await req.json();

  try {
    await db.query('DELETE FROM lottery.daily_records WHERE shop_id = $1 AND date = $2', [shopId, date]);
    return new Response(
      JSON.stringify({ message: 'Record deleted successfully' }),
      { status: 200 }
    );

  } catch (error) {
    console.error('Error deleting daily record:', error);
    return new Response(
      JSON.stringify({ error: 'Failed to delete record' }),
      { status: 500 }
    );
  }
}
