'use strict';

const { createHash, randomBytes, randomUUID } = require('node:crypto');
const jwt = require('jsonwebtoken');
const { allowsAccount } = require('../config/academicPilot');

const ACCESS_DURATION_SECONDS = 15 * 60;
const DAY_MS = 24 * 60 * 60 * 1000;
const IDLE_DURATION_MS = 7 * DAY_MS;
const ABSOLUTE_DURATION_MS = 30 * DAY_MS;
const REFRESH_GRACE_MS = 10 * 1000;
const ACCESS_PURPOSE = 'SESSION_ACCESS';

const sessionUser = {
  id: true,
  role: true,
  email: true,
  emailVerifiedAt: true,
  authVersion: true,
  deactivatedAt: true,
  mustChangePassword: true,
  companyProfile: { select: { approvalStatus: true, operationStatus: true } },
};

function refreshHash(value) {
  if (typeof value !== 'string' || value.length !== 43 || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  return createHash('sha256').update(value).digest('hex');
}

function newRefreshCredential() {
  const refreshToken = randomBytes(32).toString('base64url');
  return { refreshToken, tokenHash: refreshHash(refreshToken) };
}

function accessToken(session) {
  return jwt.sign({
    userId: session.userId,
    sid: session.id,
    role: session.role,
    authVersion: session.authVersion,
    purpose: ACCESS_PURPOSE,
  }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: ACCESS_DURATION_SECONDS,
    jwtid: randomUUID(),
  });
}

function readBearerClaims(header) {
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(header.slice(7), process.env.JWT_SECRET, { algorithms: ['HS256'], ignoreExpiration: true });
  } catch {
    return null;
  }
}

function isAccessClaims(claims) {
  return claims?.purpose === ACCESS_PURPOSE
    && typeof claims.sid === 'string'
    && typeof claims.userId === 'string'
    && Number.isInteger(claims.authVersion)
    && Number.isInteger(claims.iat)
    && Number.isInteger(claims.exp)
    && claims.exp > claims.iat
    && claims.exp - claims.iat <= ACCESS_DURATION_SECONDS;
}

function accessExpired(claims) {
  return claims.exp <= Math.floor(Date.now() / 1000);
}

function isActive(session, now) {
  return Boolean(session
    && !session.revokedAt
    && !session.user.deactivatedAt
    && allowsAccount(session.user)
    && session.absoluteExpiresAt > now
    && session.idleExpiresAt > now
    && session.authVersion === session.user.authVersion
    && session.role === session.user.role);
}

function matchesSession(session, claims) {
  return session.id === claims.sid
    && session.userId === claims.userId
    && session.role === claims.role
    && session.authVersion === claims.authVersion;
}

async function findAccessSession(db, claims) {
  const session = await db.authSession.findUnique({
    where: { id: claims.sid },
    include: { user: { select: sessionUser } },
  });
  if (!isActive(session, new Date()) || !matchesSession(session, claims)) return null;
  return session;
}

async function createSession(db, user) {
  const createdAt = new Date();
  const session = {
    id: randomUUID(),
    userId: user.id,
    role: user.role,
    authVersion: user.authVersion,
    createdAt,
    idleExpiresAt: new Date(+createdAt + IDLE_DURATION_MS),
    absoluteExpiresAt: new Date(+createdAt + ABSOLUTE_DURATION_MS),
  };
  const { refreshToken, tokenHash } = newRefreshCredential();
  const token = accessToken(session);
  return db.$transaction(async tx => {
    // El mismo usuario se bloquea al desactivar la cuenta o cambiar su contraseña.
    const [current] = await tx.$queryRaw`
      SELECT "role", "authVersion", "deactivatedAt" FROM "User"
      WHERE id = ${user.id} FOR SHARE`;
    if (!current || current.deactivatedAt || current.authVersion !== user.authVersion || current.role !== user.role) {
      return null;
    }
    await tx.authSession.create({
      data: { ...session, refreshTokens: { create: { tokenHash, createdAt } } },
    });
    return { token, refreshToken };
  });
}

// El candado de la sesión ordena todas las rotaciones y el cierre entre instancias.
async function lockByRefreshHash(tx, tokenHash) {
  const [row] = await tx.$queryRaw`
    SELECT s."id"
    FROM "AuthSession" s
    JOIN "AuthRefreshToken" t ON t."sessionId" = s."id"
    WHERE t."tokenHash" = ${tokenHash}
    FOR UPDATE OF s`;
  return row?.id;
}

async function rotateSession(db, refreshToken, authorization) {
  const tokenHash = refreshHash(refreshToken);
  if (!tokenHash) return { code: 'INVALID_SESSION' };
  const claims = authorization === undefined ? undefined : readBearerClaims(authorization);
  if (claims !== undefined && !isAccessClaims(claims)) return { code: 'INVALID_SESSION' };

  return db.$transaction(async (tx) => {
    const id = await lockByRefreshHash(tx, tokenHash);
    if (!id) return { code: 'INVALID_SESSION' };
    const session = await tx.authSession.findUnique({
      where: { id },
      include: { user: { select: sessionUser } },
    });
    if (claims && !matchesSession(session, claims)) return { code: 'INVALID_SESSION' };
    const credential = await tx.authRefreshToken.findUnique({ where: { tokenHash } });
    const now = new Date();
    if (!isActive(session, now) || (session.role === 'COMPANY'
      && session.user.companyProfile?.approvalStatus !== 'APPROVED')) return { code: 'SESSION_REVOKED' };

    if (credential.consumedAt) {
      if (+now - +credential.consumedAt <= REFRESH_GRACE_MS) return { code: 'REFRESH_IN_PROGRESS' };
      await tx.authSession.update({ where: { id }, data: { revokedAt: now } });
      return { code: 'SESSION_REVOKED' };
    }

    const next = newRefreshCredential();
    const token = accessToken(session);
    await tx.authRefreshToken.update({ where: { tokenHash }, data: { consumedAt: now } });
    await tx.authRefreshToken.create({ data: { sessionId: id, tokenHash: next.tokenHash, createdAt: now } });
    const idleExpiresAt = new Date(Math.min(+session.absoluteExpiresAt, +now + IDLE_DURATION_MS));
    await tx.authSession.update({ where: { id }, data: { idleExpiresAt } });
    return { token, refreshToken: next.refreshToken };
  }, { isolationLevel: 'ReadCommitted' });
}

async function revokeSession(db, refreshToken, authorization) {
  const claims = authorization === undefined ? undefined : readBearerClaims(authorization);
  if (claims !== undefined && !isAccessClaims(claims)) return false;

  if (refreshToken === undefined && claims && !accessExpired(claims)) {
    const now = new Date();
    const { count } = await db.authSession.updateMany({
      where: {
        id: claims.sid,
        userId: claims.userId,
        authVersion: claims.authVersion,
        role: claims.role,
        revokedAt: null,
        absoluteExpiresAt: { gt: now },
        idleExpiresAt: { gt: now },
        user: { role: claims.role, authVersion: claims.authVersion },
      },
      data: { revokedAt: now },
    });
    return count > 0;
  }

  const tokenHash = refreshHash(refreshToken);
  if (!tokenHash) return false;
  return db.$transaction(async (tx) => {
    const id = await lockByRefreshHash(tx, tokenHash);
    if (!id) return false;
    const session = await tx.authSession.findUnique({
      where: { id },
      include: { user: { select: sessionUser } },
    });
    const now = new Date();
    if (!isActive(session, now) || (claims && !matchesSession(session, claims))) return false;
    const credential = await tx.authRefreshToken.findUnique({ where: { tokenHash } });
    if (credential.consumedAt && (!claims || accessExpired(claims))) return false;
    await tx.authSession.update({ where: { id }, data: { revokedAt: now } });
    return true;
  }, { isolationLevel: 'ReadCommitted' });
}

// Retener la familia durante la vigencia de la sesión y siete días más.
async function pruneExpiredSessions(db) {
  const cutoff = new Date(Date.now() - 7 * DAY_MS);
  return db.$executeRaw`
    DELETE FROM "AuthSession"
    WHERE "id" IN (
      SELECT "id" FROM "AuthSession"
      WHERE "absoluteExpiresAt" < ${cutoff}
      ORDER BY "absoluteExpiresAt"
      LIMIT 100
      FOR UPDATE SKIP LOCKED
    )`;
}

module.exports = {
  createSession, readBearerClaims, isAccessClaims, accessExpired, findAccessSession, rotateSession, revokeSession, pruneExpiredSessions,
};
