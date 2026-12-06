import { DatabaseSync } from 'node:sqlite';

export const name = 'sqlite';
export const db = new DatabaseSync(process.env.SQLITE_PATH || './data/app.db');
db.exec('create table if not exists visits (id integer primary key autoincrement, at text not null)');

export function register(app) {
  app.get('/api/db/sqlite', (_req, res) => {
    db.prepare('insert into visits (at) values (?)').run(new Date().toISOString());
    res.json(db.prepare('select count(*) as visits from visits').get());
  });
}
