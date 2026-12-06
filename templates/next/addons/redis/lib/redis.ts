import { createClient } from 'redis';

const g = globalThis as unknown as { redisClient?: ReturnType<typeof createClient> };
export const redis = g.redisClient ?? createClient({ url: process.env.REDIS_URL });
redis.on('error', (e) => console.error('redis:', e.message));
if (process.env.NODE_ENV !== 'production') g.redisClient = redis;
