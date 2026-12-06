import { getDb } from '@/lib/sqlite';

export const dynamic = 'force-dynamic';

export function GET() {
  const db = getDb();
  db.prepare('insert into visits (at) values (?)').run(new Date().toISOString());
  return Response.json(db.prepare('select count(*) as visits from visits').get());
}
