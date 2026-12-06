import type { RowDataPacket } from 'mysql2';
import { pool } from '@/lib/mysql';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [rows] = await pool.query<RowDataPacket[]>('select now() as now, database() as db');
    return Response.json(rows[0]);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
