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
  const { id, step, data } = await req.json();

  let conn;
  try {
    // 3) get a dedicated connection & start transaction
    conn = await db.connect();
    await conn.query('BEGIN');

    // 4) perform the correct step
    if (step === 1) {
      const { price_per_lottery, lottery_quantity } = data;
      const total_worth = price_per_lottery * lottery_quantity;
      await conn.query(
        `UPDATE lottery.daily_records
           SET price_per_lottery = $1, lottery_quantity = $2, total_worth = $3
         WHERE id = $4`,
        [price_per_lottery, lottery_quantity, total_worth, id]
      );

    } else if (step === 2) {
      const { cash_given, got_tickets_total_price } = data;
      await conn.query(
        `UPDATE lottery.daily_records
           SET cash_given = $1, got_tickets_total_price = $2
         WHERE id = $3`,
        [cash_given, got_tickets_total_price, id]
      );

    } else if (step === 3) {
      const nlb = JSON.stringify(data.nlb);
      const nlb_total_price = Object.entries(data.nlb)
        .reduce((sum, [price, count]) => sum + parseFloat(price) * count, 0);
      await conn.query(
        `UPDATE lottery.daily_records
           SET nlb = $1, nlb_total_price = $2
         WHERE id = $3`,
        [nlb, nlb_total_price, id]
      );

    } else if (step === 4) {
      const dlb = JSON.stringify(data.dlb);
      const dlb_total_price = Object.entries(data.dlb)
        .reduce((sum, [price, count]) => sum + parseFloat(price) * count, 0);

      // **correct destructuring**: rows is an array of row objects
      const { rows } = await conn.query(
        `SELECT nlb_total_price, got_tickets_total_price
           FROM lottery.daily_records
          WHERE id = $1 FOR NO KEY UPDATE`,
        [id]
      );
      const record = rows[0] || { nlb_total_price: 0, got_tickets_total_price: 0 };
      const nlb_total_price = Number(parseFloat(record.nlb_total_price || '0').toFixed(2));
      const got_tickets_total_price = Number(parseFloat(record.got_tickets_total_price || '0').toFixed(2));
      
      const equality_check =
        nlb_total_price + dlb_total_price === got_tickets_total_price
          ? 1
          : 0;
      //console.log('equality_check in update', equality_check);
      //console.log('record.nlb_total_price', record.nlb_total_price, 'dlb_total_price', dlb_total_price);
      //console.log('record.got_tickets_total_price', record.got_tickets_total_price);
      await conn.query(
        `UPDATE lottery.daily_records
           SET dlb = $1, dlb_total_price = $2, equality_check = $3
         WHERE id = $4`,
        [dlb, dlb_total_price, equality_check, id]
      );

    } else if (step === 5) {
      const faulty = JSON.stringify(data.faulty);
      await conn.query(
        `UPDATE lottery.daily_records
           SET faulty = $1
         WHERE id = $2`,
        [faulty, id]
      );

    } else if (step === 6) {
      const { special_lotteries_note } = data;
      await conn.query(
        `UPDATE lottery.daily_records
           SET special_lotteries_note = $1
         WHERE id = $2`,
        [special_lotteries_note, id]
      );
    }

    // 5) commit & return
    await conn.query('COMMIT');
    return new Response(
      JSON.stringify({ message: `Step ${step} saved successfully` }),
      { status: 200 }
    );

  } catch (error) {
    // 6) rollback on error
    if (conn) await conn.query('ROLLBACK');
    console.error('Transaction error:', error);
    return new Response(
      JSON.stringify({ error: 'Failed to save step' }),
      { status: 500 }
    );

  } finally {
    // 7) always release the connection
    if (conn) conn.release();
  }
}
