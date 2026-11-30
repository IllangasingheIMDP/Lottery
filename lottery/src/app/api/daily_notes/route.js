import db from '@/lib/db';
import { requireAccess } from '@/lib/auth';

// GET - Retrieve note for a specific date
export async function GET(req) {
    const auth = await requireAccess(req);
    if (auth.error) {
        return new Response(
            JSON.stringify({ error: auth.error }),
            { status: auth.status }
        );
    }

    const { searchParams } = new URL(req.url);
    const date = searchParams.get('date');

    try {
        const { rows } = await db.query(`
            SELECT TO_CHAR(date, 'YYYY-MM-DD') as date, note
            FROM lottery.daily_notes
            WHERE date = $1
        `, [date]);

        if (rows.length === 0) {
            return new Response(JSON.stringify({ note: null }), { status: 200 });
        }

        return new Response(JSON.stringify({ note: rows[0].note }), { status: 200 });
    } catch (error) {
        return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 });
    }
}

// POST - Create or update a note for a specific date
export async function POST(req) {
    const auth = await requireAccess(req);
    if (auth.error) {
        return new Response(
            JSON.stringify({ error: auth.error }),
            { status: auth.status }
        );
    }

    const { date, note } = await req.json();
    let conn;

    try {
        conn = await db.connect();
        await conn.query('BEGIN');

        const query = `
            INSERT INTO lottery.daily_notes (date, note)
            VALUES ($1, $2)
            ON CONFLICT (date) DO UPDATE SET note = EXCLUDED.note
        `;

        await conn.query(query, [date, note]);
        await conn.query('COMMIT');
        return new Response(JSON.stringify({ message: 'Note updated successfully' }), { status: 200 });
    } catch (error) {
        if (conn) await conn.query('ROLLBACK');
        console.error('Error saving note:', error);
        return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 });
    } finally {
        if (conn) conn.release();
    }
}

// PUT - Update a specific note (same as POST in this case)
export async function PUT(req) {
    const auth = await requireAccess(req);
    if (auth.error) {
        return new Response(
            JSON.stringify({ error: auth.error }),
            { status: auth.status }
        );
    }

    const { date, note } = await req.json();
    let conn;

    try {
        conn = await db.connect();
        await conn.query('BEGIN');

        const query = `
            UPDATE lottery.daily_notes
            SET note = $1
            WHERE date = $2
        `;

        await conn.query(query, [note, date]);
        await conn.query('COMMIT');
        return new Response(JSON.stringify({ message: 'Note updated successfully' }), { status: 200 });
    } catch (error) {
        if (conn) await conn.query('ROLLBACK');
        console.error('Error updating note:', error);
        return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 });
    } finally {
        if (conn) conn.release();
    }
}

// DELETE - Delete a specific note
export async function DELETE(req) {
    const auth = await requireAccess(req);
    if (auth.error) {
        return new Response(
            JSON.stringify({ error: auth.error }),
            { status: auth.status }
        );
    }

    const { searchParams } = new URL(req.url);
    const date = searchParams.get('date');
    let conn;

    try {
        conn = await db.connect();
        await conn.query('BEGIN');

        const query = `
            DELETE FROM lottery.daily_notes
            WHERE date = $1
        `;

        await conn.query(query, [date]);
        await conn.query('COMMIT');
        return new Response(JSON.stringify({ message: 'Note deleted successfully' }), { status: 200 });
    } catch (error) {
        if (conn) await conn.query('ROLLBACK');
        console.error('Error deleting note:', error);
        return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 });
    } finally {
        if (conn) conn.release();
    }
}
