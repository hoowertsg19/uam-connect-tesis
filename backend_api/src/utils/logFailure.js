'use strict';

const knownCodes = /^(?:P\d{4}|28P01|42501|42P01|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAUTH|ENOTFOUND)$/;

function logFailure(operation, error) {
  const code = typeof error?.code === 'string' && knownCodes.test(error.code) ? error.code : 'OPERATION_FAILED';
  console.error(operation, code);
}

module.exports = { logFailure };
