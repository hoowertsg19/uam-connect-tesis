const endpoint = 'https://uam-connect-api.vercel.app/api/internal/jobs/maintenance';
const cron = '*/15 * * * *';
const timeoutMs = 65_000;
const maxResponseBytes = 4096;

function stop(code) {
  throw new Error(code);
}

async function maintenanceResult(response) {
  if (!response.headers.get('content-type')?.startsWith('application/json') || !response.body) {
    stop('INVALID_RESPONSE');
  }
  const reader = response.body.getReader();
  const bytes = new Uint8Array(maxResponseBytes);
  let offset = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > bytes.length) stop('INVALID_RESPONSE');
      bytes.set(value, offset);
      offset += value.length;
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(bytes.subarray(0, offset)));
  } catch {
    stop('INVALID_RESPONSE');
  }
  if (body?.success !== true) stop('INVALID_RESPONSE');
  if (body.data?.status === 'busy') return 'busy';
  const files = body.data?.files;
  if (body.data?.status !== 'ok' || files?.failed !== 0) stop('MAINTENANCE_INCOMPLETE');
  return 'ok';
}

export async function run(event, env, request = fetch, logger = console, signal = AbortSignal.timeout(timeoutMs)) {
  let result = 'INVALID_TRIGGER';
  try {
    if (event.cron !== cron) stop(result);
    result = 'SECRET_UNAVAILABLE';
    if (!/^[a-f0-9]{64}$/.test(env.UAM_CRON_SECRET ?? '')) stop(result);
    result = 'REQUEST_FAILED';
    const response = await request(endpoint, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.UAM_CRON_SECRET, Accept: 'application/json' },
      redirect: 'manual',
      signal,
    });
    result = response.status === 401 ? 'UNAUTHORIZED' : 'UNEXPECTED_HTTP_STATUS';
    if (response.status !== 200) {
      void response.body?.cancel().catch(() => {});
      stop(result);
    }
    result = 'INVALID_RESPONSE';
    const outcome = await maintenanceResult(response);
    logger.info('maintenance', { outcome, scheduledTime: event.scheduledTime });
    return outcome;
  } catch {
    const code = signal.aborted ? 'REQUEST_TIMEOUT' : result;
    logger.error('maintenance', { outcome: code, scheduledTime: event.scheduledTime });
    throw new Error(code);
  }
}

export default {
  async scheduled(event, env) {
    await run(event, env);
  },
};
