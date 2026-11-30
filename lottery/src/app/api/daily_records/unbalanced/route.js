// src/app/api/daily_records/unbalanced/route.js
import { requireAccess } from '@/lib/auth';
import db from '@/lib/db';

export async function GET(req) {
  const auth = await requireAccess(req);
  if (auth.error) {
    return new Response(
      JSON.stringify({ error: auth.error }),
      { status: auth.status }
    );
  }

  try {
    const { rows: records } = await db.query(`
      SELECT 
        TO_CHAR(dr.date, 'YYYY-MM-DD') AS date,
        s.id AS shop_id,
        s.name AS shop_name,
        dr.balanced,dr.faulty_total_price,(dr.total_worth - ( dr.cash_given + dr.got_tickets_total_price)) AS remaining_balance,
        CASE jsonb_typeof(dr.faulty)
          WHEN 'array' THEN (jsonb_array_length(dr.faulty) > 0)::int
          WHEN 'object' THEN (dr.faulty <> '{}'::jsonb)::int
          ELSE (dr.faulty IS NOT NULL)::int
        END AS has_faulty
      FROM lottery.daily_records dr
      JOIN lottery.shops s ON dr.shop_id = s.id
      WHERE dr.balanced = 0 
      ORDER BY dr.date DESC, s.name
    `);
    // Group records by date
    const groupedRecords = records.reduce((acc, record) => {
      const date = record.date;
      if (!acc[date]) {
        acc[date] = { date, shops: [] };
      }
      acc[date].shops.push({
        shop_id: record.shop_id,
        shop_name: record.shop_name,
        balanced: record.balanced,
        has_faulty: record.has_faulty,
        remaining_balance: record.remaining_balance,
        faulty_total_price: record.faulty_total_price
      });
      return acc;
    }, {});

    // Convert to array format
    const result = Object.values(groupedRecords);

    return new Response(JSON.stringify(result), { status: 200 });
  } catch (error) {
    console.error('GET /api/daily_records/unbalanced error:', error);
    return new Response(
      JSON.stringify({ error: 'Server error' }),
      { status: 500 }
    );
  }
}
