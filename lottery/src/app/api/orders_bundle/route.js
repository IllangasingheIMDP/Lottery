import db from '@/lib/db';
import { requireAccess } from '@/lib/auth';
import redis from '@/lib/redis';

// Parse YYYY-MM-DD as a local date to avoid UTC skew
function parseLocalYMD(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function computeDayType(dateStr) {
  const d = parseLocalYMD(dateStr);
  const day = d.getDay();
  if (day === 0) return 'SUNDAY';
  if (day === 6) return 'SATURDAY';
  return 'WEEKDAY';
}

// GET /api/orders_bundle?dates=YYYY-MM-DD,YYYY-MM-DD
// Returns all data needed for Orders page in a single call.
export async function GET(req) {
  const auth = await requireAccess(req);
  if (auth.error) {
    return new Response(JSON.stringify({ error: auth.error }), { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const datesParam = searchParams.get('dates') || searchParams.get('date');
  const includeInactive = searchParams.get('includeInactive') === 'true';

  if (!datesParam) {
    return new Response(JSON.stringify({ error: 'dates parameter required' }), { status: 400 });
  }

  const dates = datesParam.split(',').map(s => s.trim()).filter(Boolean);
  if (dates.length === 0) {
    return new Response(JSON.stringify({ error: 'No valid dates provided' }), { status: 400 });
  }

  let conn;
  try {
    conn = await db.connect();

    // Check Redis for Lottery Types
    let lotteryTypes = await redis.get('cache:lottery_types');
    if (lotteryTypes) {
      lotteryTypes = JSON.parse(lotteryTypes);
    } else {
      ({ rows: lotteryTypes } = await conn.query('SELECT id, name, category FROM lottery.lottery_types ORDER BY name'));
      await redis.set('cache:lottery_types', JSON.stringify(lotteryTypes), { EX: 86400 });
    }

    // Check Redis for Default Quantities
    let defaultQuantities = await redis.get('cache:default_quantities');
    if (defaultQuantities) {
      defaultQuantities = JSON.parse(defaultQuantities);
    } else {
      const { rows: defaultRows } = await conn.query(`
        SELECT lottery_type_id, SUM(quantity)::numeric AS default_quantity
        FROM lottery.orders
        GROUP BY lottery_type_id
      `);
      defaultQuantities = {};
      defaultRows.forEach(row => {
        defaultQuantities[row.lottery_type_id] = row.default_quantity || 0;
      });
      await redis.set('cache:default_quantities', JSON.stringify(defaultQuantities), { EX: 3600 });
    }

    // Check Redis for Shops
    const shopCacheKey = includeInactive ? 'cache:shops:all' : 'cache:shops:active';
    let shops = await redis.get(shopCacheKey);
    if (shops) {
      shops = JSON.parse(shops);
    } else {
      const shopQuery = includeInactive
        ? 'SELECT * FROM lottery.shops'
        : 'SELECT * FROM lottery.shops WHERE active = 1';
      ({ rows: shops } = await conn.query(shopQuery));
      await redis.set(shopCacheKey, JSON.stringify(shops), { EX: 86400 });
    }

    // To compute distribution logic, we need active shops IDs.
    // If we included inactive shops, filter for active ones. If not, map all.
    const activeShopIds = shops.filter(s => s.active || s.active === 1).map(s => s.id);

    const { rows: dateSpecificRows } = await conn.query(`
      SELECT shop_id, lottery_id, quantity, TO_CHAR(date, 'YYYY-MM-DD') AS date
      FROM lottery.distribution_rules
      WHERE date = ANY($1::date[])
    `, [dates]);

    const neededDayTypes = Array.from(new Set(dates.map(d => computeDayType(d))));
    const { rows: generalRows } = await conn.query(`
      SELECT DISTINCT ON (day_type, shop_id, lottery_id) shop_id, lottery_id, quantity, day_type
      FROM lottery.distribution_rules
      WHERE date IS NULL AND day_type = ANY($1::lottery.distribution_day[])
      ORDER BY day_type, shop_id, lottery_id, rule_id DESC
    `, [neededDayTypes]);

    const dateSpecificMap = {};
    for (const r of dateSpecificRows) {
      if (!dateSpecificMap[r.date]) dateSpecificMap[r.date] = {};
      if (!dateSpecificMap[r.date][r.shop_id]) dateSpecificMap[r.date][r.shop_id] = {};
      dateSpecificMap[r.date][r.shop_id][r.lottery_id] = r.quantity;
    }

    const generalMap = {};
    for (const r of generalRows) {
      if (!generalMap[r.day_type]) generalMap[r.day_type] = {};
      if (!generalMap[r.day_type][r.shop_id]) generalMap[r.day_type][r.shop_id] = {};
      generalMap[r.day_type][r.shop_id][r.lottery_id] = r.quantity;
    }

    const distributionTotals = { dates: {} };

    for (const date of dates) {
      const dayType = computeDayType(date);
      const lotteryTotals = [];
      let grandTotal = 0;

      for (const lot of lotteryTypes) {
        let total = 0;
        for (const shopId of activeShopIds) {
          const dateSpecQty = dateSpecificMap[date]?.[shopId]?.[lot.id];
          if (dateSpecQty != null) {
            total += dateSpecQty;
          } else {
            const genQty = generalMap[dayType]?.[shopId]?.[lot.id];
            if (genQty != null) total += genQty;
          }
        }
        grandTotal += total;
        lotteryTotals.push({
          lottery_id: lot.id,
          name: lot.name,
          category: lot.category,
          quantity: total,
        });
      }

      distributionTotals.dates[date] = {
        day_type: dayType,
        lottery_totals: lotteryTotals,
        grand_total: grandTotal,
      };
    }

    const fromDate = dates[0];
    const toDate = dates[dates.length - 1];
    const { rows: orderingNotes } = await conn.query(
      `
      SELECT 
        id,
        shop_id,
        TO_CHAR(note_date, 'YYYY-MM-DD') AS note_date,
        message,
        is_read,
        created_at,
        updated_at
      FROM lottery.ordering_notes
      WHERE note_date BETWEEN $1 AND $2
      ORDER BY note_date DESC, id DESC
      LIMIT 200
    `,
      [fromDate, toDate]
    );

    return new Response(
      JSON.stringify({
        lotteryTypes,
        defaultQuantities,
        shops,
        distributionTotals,
        orderingNotes,
      }),
      { status: 200 }
    );
  } catch (error) {
    console.error('GET /api/orders_bundle error:', error);
    return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 });
  } finally {
    if (conn) conn.release();
  }
}
