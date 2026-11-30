// app/api/daily_records/route.js
import { requireAccess } from '@/lib/auth';
import db from '@/lib/db';

export async function GET(req) {
  const auth = await requireAccess(req);
  if (auth.error) {
    return new Response(JSON.stringify({ error: auth.error }), { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const shop_id = searchParams.get('shop_id');
  const date = searchParams.get('date');

  if (!shop_id || !date) {
    return new Response(JSON.stringify({ error: 'Missing required parameters' }), { status: 400 });
  }

  try {
    const { rows } = await db.query(
      'SELECT d.*, s.name FROM lottery.daily_records d JOIN lottery.shops s ON d.shop_id = s.id WHERE d.shop_id = $1 AND d.date = $2',
      [shop_id, date]
    );
    
    if (rows.length === 0) {
      // No record exists yet, return an empty template
      return new Response(JSON.stringify({
        shop_id,
        date,
        nlb: '{}',
        dlb: '{}',
        faulty: '{}'
      }), { status: 200 });
    }
    
    return new Response(JSON.stringify(rows[0]), { status: 200 });
  } catch (err) {
    console.error('GET /daily_records error:', err);
    return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 });
  }
}

export async function POST(req) {
  const auth = await requireAccess(req);
  if (auth.error) {
    return new Response(JSON.stringify({ error: auth.error }), { status: auth.status });
  }

  const { id, step, data } = await req.json();
  
  if (!id || !step || !data) {
    return new Response(JSON.stringify({ error: 'Missing required fields' }), { status: 400 });
  }

  let conn;
  try {
    conn = await db.connect();
    await conn.query('BEGIN');

    if (step === 1) {
      const { price_per_lottery, lottery_quantity } = data;
      const total_worth = price_per_lottery * lottery_quantity;
      await conn.query(
        'UPDATE lottery.daily_records SET price_per_lottery = $1, lottery_quantity = $2, total_worth = $3, step = 1 WHERE id = $4',
        [price_per_lottery, lottery_quantity, total_worth, id]);
    }


   else if (step === 2) {
      const { cash_given, got_tickets_total_price, completed } = data;
      if (completed) {
        await conn.query(
          'UPDATE lottery.daily_records SET cash_given = $1, got_tickets_total_price = $2, step = 2, completed = 1 WHERE id = $3',
          [cash_given, got_tickets_total_price, id]
        );
      } else {
        await conn.query(
          'UPDATE lottery.daily_records SET cash_given = $1, got_tickets_total_price = $2, step = 2 WHERE id = $3',
          [cash_given, got_tickets_total_price, id]
        );
      }
    } else if (step === 3) {
      const nlb = JSON.stringify(data.nlb);
      const nlb_total_price = Object.entries(data.nlb).reduce(
        (sum, [price, count]) => sum + parseFloat(price) * count,
        0
      );
      await conn.query(
        'UPDATE lottery.daily_records SET nlb = $1, nlb_total_price = $2, step = 3 WHERE id = $3',
        [nlb, nlb_total_price, id]
      );
    } else if (step === 4) {
      const dlb = JSON.stringify(data.dlb);
      const dlb_total_price = Object.entries(data.dlb).reduce(
        (sum, [price, count]) => sum + parseFloat(price) * count,
        0
      );
      
      // Fetch the current record to check equality
      const { rows: records } = await conn.query(
        'SELECT nlb_total_price, got_tickets_total_price FROM lottery.daily_records WHERE id = $1 FOR NO KEY UPDATE',
        [id]
      );
      
      if (records.length === 0) {
        throw new Error('Record not found');
      }
      
      const record = records[0];
      const nlb_total_price = Number(parseFloat(record.nlb_total_price || '0').toFixed(2));
      const got_tickets_total_price = Number(parseFloat(record.got_tickets_total_price || '0').toFixed(2));
      //console.log(nlb_total_price, got_tickets_total_price, dlb_total_price);
      // Calculate equality check (1 = true, 0 = false)
      const equality_check =  ((nlb_total_price+dlb_total_price) === got_tickets_total_price) ? 1 : 0;
      //console.log(nlb_total_price, got_tickets_total_price, dlb_total_price,equality_check);
      await conn.query(
        'UPDATE lottery.daily_records SET dlb = $1, dlb_total_price = $2, equality_check = $3, step = 4 WHERE id = $4',
        [dlb, dlb_total_price, equality_check, id]
      );
    } else if (step === 5) {
      const faulty = JSON.stringify(data.faulty);
      const faulty_total_price = Object.entries(data.faulty).reduce(
        (sum, [price, count]) => sum + parseFloat(price) * count,
        0
      );
      await conn.query(
        'UPDATE lottery.daily_records SET faulty = $1, faulty_total_price = $2, step = 5 WHERE id = $3',
        [faulty, faulty_total_price, id]
      );
    } else if (step === 6) {
      const { special_lotteries_note } = data;
      await conn.query(
        'UPDATE lottery.daily_records SET special_lotteries_note = $1, step = 6, completed = 1 WHERE id = $2',
        [special_lotteries_note, id]
      );
    }
    
    // Update balanced status after relevant steps (steps 2, 5, 6 can affect balance)
    if ([2, 5, 6].includes(step)) {
      const { rows: records } = await conn.query(
        'SELECT total_worth, faulty_total_price, cash_given, got_tickets_total_price FROM lottery.daily_records WHERE id = $1',
        [id]
      );
      
      if (records.length > 0) {
        const record = records[0];
        const total_worth = Number(parseFloat(record.total_worth || '0').toFixed(2));
        const faulty_total_price = Number(parseFloat(record.faulty_total_price || '0').toFixed(2));
        const cash_given = Number(parseFloat(record.cash_given || '0').toFixed(2));
        const got_tickets_total_price = Number(parseFloat(record.got_tickets_total_price || '0').toFixed(2));
        
        const balanced = total_worth === (faulty_total_price + cash_given + got_tickets_total_price) ? 1 : 0;
        
        await conn.query(
          'UPDATE lottery.daily_records SET balanced = $1 WHERE id = $2',
          [balanced, id]
        );
      }
    }

    await conn.query('COMMIT');
    return new Response(JSON.stringify({ 
      message: `Step ${step} saved successfully`,
      id: id
    }), { status: 200 });
  } catch (error) {
    if (conn) await conn.query('ROLLBACK');
    console.error('POST /daily_records error:', error);
    return new Response(JSON.stringify({ error: 'Failed to save step' }), { status: 500 });
  } finally {
    if (conn) conn.release();
  }
}
