"use strict";
async function check(port = process.env.PORT || '3000') {
  if (!/^\d{1,5}$/.test(String(port)) || +port < 1 || +port > 65535) throw Error('INVALID_PORT');
  const res = await fetch(`http://127.0.0.1:${port}/login`, { redirect: 'error', signal: AbortSignal.timeout(2000) });
  if (res.status !== 200) throw Error('WEB_UNHEALTHY');
}
if (require.main === module) check().catch(() => { process.exitCode = 1; });
module.exports = { check };
