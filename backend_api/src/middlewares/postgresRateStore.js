'use strict';

const { createHmac } = require('node:crypto');
const { serverless } = require('../config/serverlessRuntime');
const prefix = 'web01b:rate:';

class PostgresRateStore {
  constructor(scope, db) {
    this.scope = scope;
    this.db = db;
  }

  init({ windowMs }) { this.windowMs = windowMs; }

  client() { return this.db || require('../config/prisma'); }

  key(value) {
    return prefix + this.scope + ':' + createHmac('sha256', process.env.JWT_SECRET).update(value).digest('hex');
  }

  async increment(value) {
    const [row] = await this.client().$queryRaw`
      INSERT INTO "SystemSetting" ("key", "value", "updatedAt")
      VALUES (${this.key(value)}, '1', timezone('UTC', now()) + ${this.windowMs}::float8 * interval '1 millisecond')
      ON CONFLICT ("key") DO UPDATE
      SET "value" = CASE WHEN "SystemSetting"."updatedAt" <= timezone('UTC', now()) THEN '1'
                         ELSE least("SystemSetting"."value"::bigint + 1, 2147483647)::text END,
          "updatedAt" = CASE WHEN "SystemSetting"."updatedAt" <= timezone('UTC', now()) THEN excluded."updatedAt"
                            ELSE "SystemSetting"."updatedAt" END
      RETURNING "value"::int AS "totalHits", "updatedAt" AS "resetTime"`;
    return row;
  }

  async decrement(value) {
    await this.client().$executeRaw`UPDATE "SystemSetting" SET "value" = greatest("value"::int - 1, 0)::text
      WHERE "key" = ${this.key(value)} AND "updatedAt" > timezone('UTC', now())`;
  }

  async resetKey(value) {
    await this.client().systemSetting.deleteMany({ where: { key: this.key(value) } });
  }
}

function rateStore(scope) {
  return serverless() ? { store: new PostgresRateStore(scope) } : {};
}

function pruneRateStore(db) {
  return db.$executeRaw`DELETE FROM "SystemSetting" WHERE "key" IN (
    SELECT "key" FROM "SystemSetting"
    WHERE "key" LIKE ${prefix + '%'} AND "updatedAt" < timezone('UTC', now()) - interval '1 hour'
    ORDER BY "updatedAt" LIMIT 200 FOR UPDATE SKIP LOCKED
  )`;
}

module.exports = { PostgresRateStore, rateStore, pruneRateStore };
