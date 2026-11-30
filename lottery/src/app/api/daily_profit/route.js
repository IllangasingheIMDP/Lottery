import db from '@/lib/db';
import { requireAccess } from '@/lib/auth';

// GET - List daily profits, with optional filters
// Query params supported:
// - id: number (fetch single by id)
// - date: YYYY-MM-DD (exact date)
// - from, to: YYYY-MM-DD (date range)
export async function GET(req) {
	const auth = await requireAccess(req);
	if (auth.error) {
		return new Response(JSON.stringify({ error: auth.error }), { status: auth.status });
	}
	try {
		const { searchParams } = new URL(req.url);
		const id = searchParams.get('id');
		const date = searchParams.get('date');
		const from = searchParams.get('from');
		const to = searchParams.get('to');

		const where = [];
		const params = [];

		if (id) {
			where.push(`id = $${params.push(id)}`);
		}
		if (date) {
			where.push(`date = $${params.push(date)}`);
		}
		if (from) {
			where.push(`date >= $${params.push(from)}`);
		}
		if (to) {
			where.push(`date <= $${params.push(to)}`);
		}

		const sql = `
			SELECT 
				id,
				TO_CHAR(date, 'YYYY-MM-DD') AS date,
				kumara_profit,
				manager_profit,
				(kumara_profit::bigint + manager_profit) AS total_profit
			FROM lottery.daily_profit
			${where.length ? 'WHERE ' + where.join(' AND ') : ''}
			ORDER BY date DESC, id DESC
		`;

		const { rows } = await db.query(sql, params);
		return new Response(JSON.stringify(rows), { status: 200 });
	} catch (error) {
		console.error('GET /api/daily_profit error:', error);
		return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 });
	}
}

// POST - Create a new daily profit record (editor only)
export async function POST(req) {
	const auth = await requireAccess(req);
	if (auth.error) {
		return new Response(JSON.stringify({ error: auth.error }), { status: auth.status });
	}

	let conn;
	try {
		const { date, kumara_profit, manager_profit } = await req.json();

		if (!date || kumara_profit === undefined || kumara_profit === null || manager_profit === undefined || manager_profit === null) {
			return new Response(
				JSON.stringify({ error: 'date, kumara_profit, and manager_profit are required' }),
				{ status: 400 }
			);
		}

		// Validate profits are numbers
		if (typeof kumara_profit !== 'number' || !Number.isInteger(kumara_profit)) {
			return new Response(
				JSON.stringify({ error: 'kumara_profit must be an integer' }),
				{ status: 400 }
			);
		}

		if (typeof manager_profit !== 'number' || !Number.isInteger(manager_profit)) {
			return new Response(
				JSON.stringify({ error: 'manager_profit must be an integer' }),
				{ status: 400 }
			);
		}

		conn = await db.connect();
		await conn.query('BEGIN');
		// Preserve the imported non-unique date index while serializing saves for the same date.
		await conn.query("SELECT pg_advisory_xact_lock(hashtext('lottery.daily_profit'), $1::date - DATE '2000-01-01')", [date]);
		const values = [date, kumara_profit, manager_profit];
		const { rowCount } = await conn.query(
			'UPDATE lottery.daily_profit SET kumara_profit = $2, manager_profit = $3 WHERE date = $1',
			values,
		);
		if (!rowCount) {
			await conn.query('INSERT INTO lottery.daily_profit (date, kumara_profit, manager_profit) VALUES ($1, $2, $3)', values);
		}
		await conn.query('COMMIT');
		return new Response(JSON.stringify({
			message: rowCount ? 'Daily profit record updated successfully (existing date found)' : 'Daily profit record created successfully',
			action: rowCount ? 'updated' : 'created',
			total_profit: kumara_profit + manager_profit,
		}), { status: rowCount ? 200 : 201 });
	} catch (error) {
		if (conn) await conn.query('ROLLBACK');
		console.error('POST /api/daily_profit error:', error);
		return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 });
	} finally {
		conn?.release();
	}
}

// PUT - Update an existing daily profit record (by id or by date) (editor only)
export async function PUT(req) {
	const auth = await requireAccess(req);
	if (auth.error) {
		return new Response(JSON.stringify({ error: auth.error }), { status: auth.status });
	}

	try {
		const { id, date, kumara_profit, manager_profit } = await req.json();
		
		if (kumara_profit === undefined || kumara_profit === null || manager_profit === undefined || manager_profit === null) {
			return new Response(JSON.stringify({ error: 'kumara_profit and manager_profit are required' }), { status: 400 });
		}

		// Validate profits are numbers
		if (typeof kumara_profit !== 'number' || !Number.isInteger(kumara_profit)) {
			return new Response(
				JSON.stringify({ error: 'kumara_profit must be an integer' }),
				{ status: 400 }
			);
		}

		if (typeof manager_profit !== 'number' || !Number.isInteger(manager_profit)) {
			return new Response(
				JSON.stringify({ error: 'manager_profit must be an integer' }),
				{ status: 400 }
			);
		}

		let sql, params;
		if (id) {
			sql = 'UPDATE lottery.daily_profit SET date = COALESCE($1, date), kumara_profit = $2, manager_profit = $3 WHERE id = $4';
			params = [date ?? null, kumara_profit, manager_profit, id];
		} else if (date) {
			sql = 'UPDATE lottery.daily_profit SET kumara_profit = $1, manager_profit = $2 WHERE date = $3';
			params = [kumara_profit, manager_profit, date];
		} else {
			return new Response(
				JSON.stringify({ error: 'Provide either id or date' }),
				{ status: 400 }
			);
		}

		const result = await db.query(sql, params);
		if (result.rowCount === 0) {
			return new Response(JSON.stringify({ error: 'Daily profit record not found' }), { status: 404 });
		}
		return new Response(JSON.stringify({ 
			message: 'Daily profit record updated successfully',
			total_profit: kumara_profit + manager_profit
		}), { status: 200 });
	} catch (error) {
		// Handle unique key conflict when changing date
		if (error && error.code === '23505') {
			return new Response(
				JSON.stringify({ error: 'Another profit record already exists for this date' }),
				{ status: 409 }
			);
		}
		console.error('PUT /api/daily_profit error:', error);
		return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 });
	}
}

// DELETE - Remove a daily profit record (by id or by date) (editor only)
export async function DELETE(req) {
	const auth = await requireAccess(req);
	if (auth.error) {
		return new Response(JSON.stringify({ error: auth.error }), { status: auth.status });
	}

	try {
		const { searchParams } = new URL(req.url);
		const id = searchParams.get('id');
		const date = searchParams.get('date');

		let sql, params;
		if (id) {
			sql = 'DELETE FROM lottery.daily_profit WHERE id = $1';
			params = [id];
		} else if (date) {
			sql = 'DELETE FROM lottery.daily_profit WHERE date = $1';
			params = [date];
		} else {
			return new Response(
				JSON.stringify({ error: 'Provide either id or date' }),
				{ status: 400 }
			);
		}

		const result = await db.query(sql, params);
		if (result.rowCount === 0) {
			return new Response(JSON.stringify({ error: 'Daily profit record not found' }), { status: 404 });
		}
		return new Response(JSON.stringify({ message: 'Daily profit record deleted successfully' }), { status: 200 });
	} catch (error) {
		console.error('DELETE /api/daily_profit error:', error);
		return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 });
	}
}
