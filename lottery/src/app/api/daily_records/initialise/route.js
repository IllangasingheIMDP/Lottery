// app/api/daily_records/initialise/route.js
import { requireAccess } from '@/lib/auth';
import db from '@/lib/db';

export async function POST(req) {
  const auth = await requireAccess(req);
  if (auth.error) {
    return new Response(JSON.stringify({ error: auth.error }), { status: auth.status });
  }

  const body = await req.json();
  const { shop_id, date, data } = body;
  
  if (!shop_id || !date || !data) {
    return new Response(JSON.stringify({ error: 'Missing required fields' }), { status: 400 });
  }

  let conn;
  try {
    conn = await db.connect();
    await conn.query('BEGIN');

    const { price_per_lottery, lottery_quantity } = data;
    const total_worth = price_per_lottery * lottery_quantity;
    const values = [shop_id, date, price_per_lottery, lottery_quantity, total_worth];
    const { rows: [inserted] } = await conn.query(
      `INSERT INTO lottery.daily_records (shop_id, date, price_per_lottery, lottery_quantity, total_worth, step, completed)
       VALUES ($1, $2, $3, $4, $5, 1, 0)
       ON CONFLICT (shop_id, date) DO NOTHING RETURNING id`,
      values,
    );

    const record = inserted ?? (await conn.query(
      `UPDATE lottery.daily_records
          SET price_per_lottery = $3, lottery_quantity = $4, total_worth = $5, step = 1
        WHERE shop_id = $1 AND date = $2 RETURNING id`,
      values,
    )).rows[0];
    if (!record) throw new Error('The record was removed during initialization');

    await conn.query('COMMIT');
    return new Response(JSON.stringify({
      recordId: record.id,
      message: inserted ? 'New record created successfully' : 'Record updated successfully',
    }), { status: inserted ? 201 : 200 });
  } catch (error) {
    if (conn) await conn.query('ROLLBACK');
    console.error('POST /daily_records/initialise error:', error);
    return new Response(JSON.stringify({ error: 'Failed to save record' }), { status: 500 });
  } finally {
    if (conn) conn.release();
  }
}
