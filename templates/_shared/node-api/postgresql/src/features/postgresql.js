import pg from 'pg';

export const name = 'postgresql';
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

export function register(app) {
  app.get('/api/db/postgres', async (_req, res) => {
    try {
      const r = await pool.query('select now() as now, current_database() as db');
      res.json(r.rows[0]);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
}
