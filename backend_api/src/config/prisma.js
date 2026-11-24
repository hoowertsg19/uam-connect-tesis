const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { serverless } = require('./serverlessRuntime');
const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL no esta definida en el entorno.');
}

const poolMax = process.env.DATABASE_POOL_MAX?.trim();
if (poolMax && (!/^[1-9]\d*$/.test(poolMax) || !Number.isSafeInteger(Number(poolMax)) || (serverless() && Number(poolMax) < 2))) {
  throw new Error('DATABASE_POOL_MAX_INVALID');
}
const options = {
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
  ...(poolMax ? { max: Number(poolMax) } : serverless() ? { max: 4 } : {}),
  ...(serverless() && { idleTimeoutMillis: 5000, maxLifetimeSeconds: 90 }),
};
if (process.env.VERCEL === '1') {
  const url = new URL(options.connectionString);
  if (!url.hostname.endsWith('.pooler.supabase.com') || url.port !== '6543' ||
      url.searchParams.getAll('sslmode').length !== 1 || url.searchParams.get('sslmode') !== 'verify-full' ||
      url.searchParams.has('host') || process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
    throw new Error('VERCEL_SUPABASE_TRANSACTION_TLS_REQUIRED');
  }
}
const pool = serverless() ? new Pool(options) : null;
if (process.env.VERCEL === '1') require('@vercel/functions').attachDatabasePool(pool);
const adapter = new PrismaPg(pool || options, { disposeExternalPool: true });

const prisma = global.prisma || new PrismaClient({ adapter });

if (process.env.NODE_ENV !== 'production') {
  global.prisma = prisma;
}

module.exports = prisma;