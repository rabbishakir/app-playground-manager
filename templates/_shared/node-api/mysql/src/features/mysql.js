import mysql2 from 'mysql2/promise';

export const name = 'mysql';
export const pool = mysql2.createPool(process.env.MYSQL_URL);

export function register(app) {
  app.get('/api/db/mysql', async (_req, res) => {
    try {
      const [rows] = await pool.query('select now() as now, database() as db');
      res.json(rows[0]);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
}
