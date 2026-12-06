import { pool } from './postgresql.js';

export const name = 'notes';

export function register(app) {
  const ready = pool.query(
    'create table if not exists notes (id serial primary key, text text not null, created_at timestamptz not null default now())',
  );

  app.get('/api/notes', async (_req, res) => {
    try {
      await ready;
      res.json((await pool.query('select id, text, created_at from notes order by id desc')).rows);
    } catch (e) { res.status(500).json({ error: e.message }); }
  });
  app.post('/api/notes', async (req, res) => {
    const text = String(req.body?.text ?? '').trim();
    if (!text) return res.status(400).json({ error: 'text is required' });
    try {
      await ready;
      res.status(201).json((await pool.query('insert into notes (text) values ($1) returning id, text, created_at', [text])).rows[0]);
    } catch (e) { res.status(500).json({ error: e.message }); }
  });
  app.delete('/api/notes/:id', async (req, res) => {
    try {
      await ready;
      await pool.query('delete from notes where id = $1', [Number(req.params.id)]);
      res.status(204).end();
    } catch (e) { res.status(500).json({ error: e.message }); }
  });
}
