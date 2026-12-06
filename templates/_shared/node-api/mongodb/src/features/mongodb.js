import { MongoClient } from 'mongodb';

export const name = 'mongodb';
export const client = new MongoClient(process.env.MONGODB_URL);

export function register(app) {
  app.get('/api/db/mongo', async (_req, res) => {
    try {
      await client.connect();
      const r = await client.db('admin').command({ ping: 1 });
      res.json({ ok: r.ok === 1 });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
}
