import assert from 'node:assert/strict';
import test from 'node:test';
import worker, { run } from './src/index.mjs';

const event = { cron: '*/15 * * * *', scheduledTime: 0 };
const env = { UAM_CRON_SECRET: '1'.repeat(64) };
const payload = { success: true, data: { status: 'ok', files: { failed: 0 } } };

function harness() {
  const messages = [];
  const capture = (...args) => messages.push(args);
  return { messages, logger: { info: capture, error: capture } };
}

test('scheduled only, POST fixed HTTPS with Bearer and redirect disabled', async () => {
  const { logger } = harness();
  assert.deepEqual(Object.keys(worker), ['scheduled']);
  assert.equal(await run(event, env, async (url, options) => {
    assert.equal(url, 'https://uam-connect-api.vercel.app/api/internal/jobs/maintenance');
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'manual');
    assert.equal(options.headers.Authorization, 'Bearer ' + env.UAM_CRON_SECRET);
    assert.ok(options.signal instanceof AbortSignal);
    return Response.json(payload);
  }, logger), 'ok');
});

test('reports busy distinctly and validates the functional result', async () => {
  const { logger } = harness();
  await assert.rejects(run(event, env, async () => Response.json({ ...payload, data: { status: 'partial' } }), logger), /INVALID_RESPONSE/);
  assert.equal(await run(event, env, async () => Response.json({ ...payload, data: { status: 'busy' } }), logger), 'busy');
});

test('rejects HTTP 401, redirects and oversized responses without emitting bodies', async () => {
  const { logger, messages } = harness();
  await assert.rejects(run(event, env, async () => new Response(env.UAM_CRON_SECRET, {status: 401}), logger), /UNAUTHORIZED/);
  await assert.rejects(run(event, env, async () => Response.redirect('https://example.test'), logger), /UNEXPECTED_HTTP_STATUS/);
  await assert.rejects(run(event, env, async () => Response.json({ details: 'x'.repeat(4097) }), logger), /INVALID_RESPONSE/);
  assert.ok(!JSON.stringify(messages).includes(env.UAM_CRON_SECRET));
});

test('missing secret and wrong schedule never call the API', async () => {
  const { logger } = harness();
  const unexpected = () => assert.fail('outbound request');
  await assert.rejects(run(event, {}, unexpected, logger), /SECRET_UNAVAILABLE/);
  await assert.rejects(run({ ...event, cron: '* * * * *' }, env, unexpected, logger), /INVALID_TRIGGER/);
});

test('normalizes timeout and network errors', async () => {
  const { logger, messages } = harness();
  const reject = async () => { throw new Error(env.UAM_CRON_SECRET); };
  await assert.rejects(run(event, env, reject, logger, AbortSignal.abort()), /REQUEST_TIMEOUT/);
  await assert.rejects(run(event, env, reject, logger), /REQUEST_FAILED/);
  assert.ok(!JSON.stringify(messages).includes(env.UAM_CRON_SECRET));
});
