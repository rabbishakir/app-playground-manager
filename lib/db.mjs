import { cfg } from './config.mjs';
import { run, rand } from './util.mjs';

export const dbIdent = (slug) => 'p_' + slug.replace(/-/g, '_').slice(0, 28);

async function psql(sql) {
  return run('docker', ['exec', '-i', cfg.pg.container, 'psql', '-U', cfg.pg.admin, '-d', cfg.pg.adminDb, '-v', 'ON_ERROR_STOP=1', '-At'], { input: sql });
}
async function mysql(sql) {
  return run('docker', ['exec', '-i', cfg.mysql.container, 'sh', '-c', 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD"'], { input: sql });
}

export async function provisionPostgres(slug) {
  const name = dbIdent(slug);
  const exists = await psql(`SELECT 1 FROM pg_database WHERE datname='${name}' UNION SELECT 1 FROM pg_roles WHERE rolname='${name}';`);
  if (exists.code !== 0) throw new Error('PostgreSQL is not reachable: ' + exists.stderr.trim());
  if (exists.stdout.trim()) throw new Error(`PostgreSQL database/role "${name}" already exists; remove it first or pick another name`);
  const password = rand(32);
  const r = await psql(
    `CREATE ROLE ${name} LOGIN PASSWORD '${password}';\nCREATE DATABASE ${name} OWNER ${name};\nREVOKE ALL ON DATABASE ${name} FROM PUBLIC;\n`
  );
  if (r.code !== 0) throw new Error('PostgreSQL provisioning failed: ' + r.stderr.trim());
  return { host: cfg.pg.container, port: 5432, db: name, user: name, password };
}
export async function dropPostgres(slug) {
  const name = dbIdent(slug);
  return psql(`DROP DATABASE IF EXISTS ${name} WITH (FORCE);\nDROP ROLE IF EXISTS ${name};\n`);
}

export async function provisionMysql(slug) {
  const name = dbIdent(slug);
  const exists = await mysql(`SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='${name}';`);
  if (exists.code !== 0) throw new Error('MySQL is not reachable: ' + exists.stderr.trim());
  if (exists.stdout.includes(name)) throw new Error(`MySQL database "${name}" already exists; remove it first or pick another name`);
  const password = rand(32);
  const r = await mysql(
    `CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4;\nCREATE USER '${name}'@'%' IDENTIFIED BY '${password}';\nGRANT ALL PRIVILEGES ON \`${name}\`.* TO '${name}'@'%';\n`
  );
  if (r.code !== 0) throw new Error('MySQL provisioning failed: ' + r.stderr.trim());
  return { host: cfg.mysql.container, port: 3306, db: name, user: name, password };
}
export async function dropMysql(slug) {
  const name = dbIdent(slug);
  return mysql(`DROP DATABASE IF EXISTS \`${name}\`;\nDROP USER IF EXISTS '${name}'@'%';\n`);
}

export const provisioners = {
  postgres: { provision: provisionPostgres, drop: dropPostgres },
  mysql: { provision: provisionMysql, drop: dropMysql },
};
