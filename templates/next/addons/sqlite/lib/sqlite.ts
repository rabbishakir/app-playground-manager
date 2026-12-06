import { DatabaseSync } from 'node:sqlite';

let db: DatabaseSync | undefined;
export function getDb() {
  if (!db) {
    db = new DatabaseSync(process.env.SQLITE_PATH || './data/app.db');
    db.exec('create table if not exists visits (id integer primary key autoincrement, at text not null)');
  }
  return db;
}
