import { readFileSync } from 'node:fs';
import { Pool, types } from 'pg';

let pool;

function getPool() {
  if (pool) return pool;

  const value = process.env.DATABASE_URL ?? '';
  const endpoint = URL.canParse(value) ? new URL(value) : null;
  if (!endpoint || !['postgres:', 'postgresql:'].includes(endpoint.protocol) || !endpoint.hostname || !endpoint.username) {
    throw new Error('DATABASE_URL must be a PostgreSQL connection URL.');
  }
  const host = endpoint.hostname.replace(/^\[|\]$/g, '');
  const ca = process.env.DATABASE_CA?.replace(/\\n/g, '\n') ||
    (process.env.DATABASE_CA_FILE && readFileSync(process.env.DATABASE_CA_FILE, 'utf8'));
  const loopback = ['localhost', '127.0.0.1', '::1'].includes(host);

  pool = new Pool({
    host,
    port: endpoint.port ? Number(endpoint.port) : 5432,
    database: decodeURIComponent(endpoint.pathname.slice(1)) || 'postgres',
    user: decodeURIComponent(endpoint.username),
    password: decodeURIComponent(endpoint.password),
    // Use the configured CA independently of any SSL parameters in the URL.
    ssl: loopback && !ca ? false : { ca: ca || undefined, rejectUnauthorized: true },
    max: 2,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 8000,
    types: {
      getTypeParser(oid, format) {
        if (format !== 'binary') {
          if (oid === types.builtins.DATE) return (value) => value;
          if (oid === types.builtins.TIMESTAMP) return (value) => new Date(`${value.replace(' ', 'T')}Z`);
          if (oid === types.builtins.INT8) return (value) => {
            const number = Number(value);
            return Number.isSafeInteger(number) ? number : value;
          };
        }
        return types.getTypeParser(oid, format);
      },
    },
  });
  pool.on('error', (error) => console.error('PostgreSQL pool connection error', error.code ?? error.name));
  return pool;
}

const db = {
  query: (sql, values) => getPool().query(sql, values),
  connect: () => getPool().connect(),
};

export default db;
