import { createClient } from 'redis';

export const name = 'redis';
export const client = createClient({ url: process.env.REDIS_URL });
client.on('error', (e) => console.error('redis:', e.message));

export function register(app) {
  app.get('/api/cache/hits', async (_req, res) => {
    try {
      if (!client.isOpen) await client.connect();
      res.json({ hits: await client.incr('hits') });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
}
