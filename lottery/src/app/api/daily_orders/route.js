import db from '@/lib/db';
import { requireAccess } from '@/lib/auth';
export async function GET(req) {
    const auth = await requireAccess(req);
    if (auth.error) {
      return new Response(
        JSON.stringify({ error: auth.error }),
        { status: auth.status }
      );
    }
    const { searchParams } = new URL(req.url);
    const dates = searchParams.get('dates')?.split(',').map((date) => date.trim()).filter(Boolean);
    if (!dates?.length) {
        return new Response(JSON.stringify({ error: 'dates parameter required' }), { status: 400 });
    }
    try {
        const { rows } = await db.query(`
            SELECT date, lottery_type_id, quantity
            FROM lottery.daily_orders
            WHERE date = ANY($1::date[])
        `, [dates]);
        const dailyOrders = {};
        rows.forEach(row => {
            if (!dailyOrders[row.date]) dailyOrders[row.date] = {};
            dailyOrders[row.date][row.lottery_type_id] = row.quantity;
        });

        return new Response(JSON.stringify(dailyOrders), { status: 200 });
    } catch (error) {
        return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 });
    }
}

export async function POST(req) {
    const auth = await requireAccess(req);
    if (auth.error) {
        return new Response(
            JSON.stringify({ error: auth.error }),
            { status: auth.status }
        );
    }
    try {
        const orders = await req.json();
        if (!Array.isArray(orders) || orders.length === 0) {
            return new Response(JSON.stringify({ error: 'No orders provided' }), { status: 400 });
        }
        await db.query(
            `INSERT INTO lottery.daily_orders (date, lottery_type_id, quantity)
             SELECT DISTINCT ON (date, lottery_type_id) date, lottery_type_id, quantity
             FROM unnest($1::date[], $2::int[], $3::int[]) WITH ORDINALITY
               AS incoming(date, lottery_type_id, quantity, position)
             ORDER BY date, lottery_type_id, position DESC
             ON CONFLICT (date, lottery_type_id) DO UPDATE SET quantity = EXCLUDED.quantity`,
            [orders.map((order) => order.date), orders.map((order) => order.lottery_type_id), orders.map((order) => order.quantity)],
        );
        return new Response(JSON.stringify({ message: 'Daily orders updated' }), { status: 200 });
    } catch (error) {
        console.error('Error saving orders:', error); // Log for debugging
        return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 });
    }
}
