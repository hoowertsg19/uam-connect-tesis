'use strict';

const jwt = require('jsonwebtoken');
const { createSession } = require('../../src/services/authSessionService');

async function fixtureAccess(db, user, { claims, options } = {}) {
  const { token } = await createSession(db, { ...user, authVersion: user.authVersion ?? 0 });
  if (!claims && !options) return token;

  const { exp, iat, ...payload } = jwt.decode(token);
  const { expiresIn = 900, ...signatureOptions } = options || {};
  const issuedAt = expiresIn < 0 ? iat + expiresIn - 900 : iat;
  return jwt.sign({ ...payload, iat: issuedAt, ...claims }, process.env.JWT_SECRET, {
    ...signatureOptions,
    expiresIn: expiresIn < 0 ? 900 : expiresIn,
  });
}

module.exports = { fixtureAccess };
