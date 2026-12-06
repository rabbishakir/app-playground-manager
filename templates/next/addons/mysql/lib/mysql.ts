import mysql from 'mysql2/promise';

const g = globalThis as unknown as { mysqlPool?: mysql.Pool };
export const pool = g.mysqlPool ?? mysql.createPool(process.env.MYSQL_URL as string);
if (process.env.NODE_ENV !== 'production') g.mysqlPool = pool;
