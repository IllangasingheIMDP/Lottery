import db from '@/lib/db';
import { requireAccess } from '@/lib/auth';
import redis from '@/lib/redis';

export async function GET(req) {
  const auth = await requireAccess(req);
  if (auth.error) {
    return new Response(
      JSON.stringify({ error: auth.error }),
      { status: auth.status }
    );
  }

  try {
    const { rows: orders } = await db.query('SELECT * FROM lottery.orders');
    return new Response(JSON.stringify(orders), { status: 200 });
  } catch (error) {
    return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 });
  }
}
export async function POST(req) {
  const auth = await requireAccess(req);
  if (auth.error) {
    return new Response(JSON.stringify({ error: auth.error }), { status: auth.status });
  }

  try {
    const orders = await req.json();
    if (!Array.isArray(orders) || orders.length === 0) {
      return new Response(JSON.stringify({ error: 'No orders provided' }), { status: 400 });
    }

    await db.query(
      `INSERT INTO lottery.orders (shop_id, lottery_type_id, quantity)
       SELECT DISTINCT ON (shop_id, lottery_type_id) shop_id, lottery_type_id, quantity
       FROM unnest($1::int[], $2::int[], $3::int[]) WITH ORDINALITY
         AS incoming(shop_id, lottery_type_id, quantity, position)
       ORDER BY shop_id, lottery_type_id, position DESC
       ON CONFLICT (shop_id, lottery_type_id) DO UPDATE SET quantity = EXCLUDED.quantity`,
      [orders.map((order) => order.shop_id), orders.map((order) => order.lottery_type_id), orders.map((order) => order.quantity)],
    );

    // Invalidate default quantities cache since they are aggregates of orders
    await redis.del('cache:default_quantities');

    return new Response(JSON.stringify({ message: 'Orders updated' }), { status: 200 });
  } catch (error) {
    console.error('Error processing orders:', error); // Log for debugging
    return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 });
  }
}
