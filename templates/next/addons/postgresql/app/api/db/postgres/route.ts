import { pool } from '@/lib/postgres';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const r = await pool.query('select now() as now, current_database() as db');
    return Response.json(r.rows[0]);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
