import { redis } from '@/lib/redis';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    if (!redis.isOpen) await redis.connect();
    return Response.json({ hits: await redis.incr('hits') });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
