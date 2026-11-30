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
    const type = searchParams.get('type');

    // Route to GET_LOAN_RECORDS if type is loan_records
    if (type === 'loan_records') {
        return GET_LOAN_RECORDS(req);
    }

    // Original GET logic for shop loans
    const shopId = searchParams.get('shop_id');
    if (!shopId) {
        return new Response(
            JSON.stringify({ error: 'Shop ID is required' }),
            { status: 400 }
        );
    }

    try {
        // Calculate unbalanced amount for the shop
        const { rows: result } = await db.query(`
            SELECT 
                SUM(total_worth - (cash_given + COALESCE(nlb_total_price, 0) + COALESCE(dlb_total_price, 0) + COALESCE(faulty_total_price, 0))) as unbalanced_amount
            FROM lottery.daily_records
            WHERE shop_id = $1
            AND balanced = 0
            AND date >= '2025-05-12'
        `, [shopId]);

        const unbalancedAmount = result[0]?.unbalanced_amount || 0;

        return new Response(
            JSON.stringify({ 
                shop_id: shopId,
                unbalanced_amount: unbalancedAmount
            }),
            { status: 200 }
        );

    } catch (error) {
        console.error('GET /api/loans error:', error);
        return new Response(
            JSON.stringify({ error: 'Server error' }),
            { status: 500 }
        );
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

    let conn;
    try {
        const { shop_id, amount, payment_date } = await req.json();
        const payment = Number(amount);

        if (!shop_id || !Number.isFinite(payment) || payment <= 0 || !payment_date) {
            return new Response(
                JSON.stringify({ error: 'Shop ID, amount, and payment date are required' }),
                { status: 400 }
            );
        }

        conn = await db.connect();
        await conn.query('BEGIN');
        await conn.query('SELECT id FROM lottery.shops WHERE id = $1 FOR NO KEY UPDATE', [shop_id]);

        // Check for an existing loan record for the same day.
        const { rows: [existingLoan] } = await conn.query(`
            SELECT id
            FROM lottery.loan_records
            WHERE shop_id = $1
            AND payment_date::date = $2::date
            ORDER BY id
            LIMIT 1
        `, [shop_id, payment_date]);

        // Get unbalanced records ordered by date
        const { rows: records } = await conn.query(`
            SELECT 
                id,
                date,
                total_worth,
                cash_given,
                COALESCE(nlb_total_price, 0) as nlb_total_price,
                COALESCE(dlb_total_price, 0) as dlb_total_price,
                COALESCE(faulty_total_price, 0) as faulty_total_price
            FROM lottery.daily_records
            WHERE shop_id = $1
            AND balanced = 0
            AND date >= '2025-05-12'
            ORDER BY date, id
            FOR NO KEY UPDATE
        `, [shop_id]);
        let remainingAmount = payment;
        const updatedRecords = [];

        // Process each record
        for (const record of records) {
            if (remainingAmount <= 0) break;

            const currentUnbalanced = Number(record.total_worth) - 
                (Number(record.cash_given) + Number(record.nlb_total_price) + Number(record.dlb_total_price) + Number(record.faulty_total_price));
            if (currentUnbalanced > 0) {
                const paymentAmount = Math.min(remainingAmount, currentUnbalanced);
                const newCashGiven = Number(record.cash_given) + paymentAmount;
                const isBalanced = paymentAmount >= currentUnbalanced;
                // Update the record
                await conn.query(`
                    UPDATE lottery.daily_records
                    SET 
                        cash_given = $1,
                        balanced = $2
                    WHERE id = $3 AND date = $4
                `, [newCashGiven, isBalanced ? 1 : 0, record.id, record.date]);
                // Add to updated records
                updatedRecords.push({
                    record_id: record.id,
                    date: record.date,
                    payment_amount: paymentAmount,
                    is_balanced: isBalanced
                });

                remainingAmount -= paymentAmount;
            }
        }

        // Update or insert loan record
        if (existingLoan) {
            await conn.query(`
                UPDATE lottery.loan_records
                SET amount = amount + $1
                WHERE id = $2
            `, [payment, existingLoan.id]);
        } else {
            await conn.query(`
                INSERT INTO lottery.loan_records (shop_id, amount, payment_date)
                VALUES ($1, $2, $3)
            `, [shop_id, payment, payment_date]);
        }

        await conn.query('COMMIT');
        return new Response(
            JSON.stringify({
                shop_id,
                total_payment: amount,
                payment_date,
                remaining_amount: remainingAmount,
                updated_records: updatedRecords,
                is_additional: Boolean(existingLoan)
            }),
            { status: 200 }
        );

    } catch (error) {
        if (conn) await conn.query('ROLLBACK');
        console.error('POST /api/loans error:', error);
        return new Response(
            JSON.stringify({ error: 'Server error' }),
            { status: 500 }
        );
    } finally {
        conn?.release();
    }
}

// Add this new function after the existing POST function
async function GET_LOAN_RECORDS(req) {
    try {
        const { searchParams } = new URL(req.url);
        const date = searchParams.get('date');

        if (!date) {
            return new Response(
                JSON.stringify({ error: 'Date is required' }),
                { status: 400 }
            );
        }

        // Get all loan records for the specified date with shop details
        const { rows: loanRecords } = await db.query(`
            SELECT 
                lr.id,
                lr.shop_id,
                s.name as shop_name,
                lr.amount,
                lr.payment_date
            FROM lottery.loan_records lr
            JOIN lottery.shops s ON lr.shop_id = s.id
            WHERE lr.payment_date::date = $1::date
            ORDER BY s.name ASC
        `, [date]);

        // Calculate total amount for the day
        const totalAmount = Number(loanRecords.reduce((sum, record) => sum + Number(record.amount), 0).toFixed(2));

        return new Response(
            JSON.stringify({ 
                date: date,
                total_amount: totalAmount,
                records: loanRecords
            }),
            { status: 200 }
        );

    } catch (error) {
        console.error('GET_LOAN_RECORDS /api/loans error:', error);
        return new Response(
            JSON.stringify({ error: 'Server error' }),
            { status: 500 }
        );
    }
}
