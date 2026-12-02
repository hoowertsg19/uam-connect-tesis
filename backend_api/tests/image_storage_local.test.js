'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const sharp = require('sharp');
const { enabled, imageStore, prepareImage } = require('../src/services/imageStorage');

test('almacenamiento local aísla fotos privadas, evita sobrescrituras y permite retirar objetos', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'uam-images-test-'));
  const env = { IMAGE_STORAGE_PROVIDER: 'local', IMAGE_LOCAL_DIR: root, NODE_ENV: 'test' };
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(async () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await fs.rm(root, { recursive: true, force: true });
  });

  assert.equal(enabled(), true);
  const png = await sharp({ create: { width: 12, height: 12, channels: 3, background: '#0099a8' } }).png().toBuffer();
  await assert.rejects(prepareImage(png.subarray(0, 12)), { statusCode: 400 });
  const photo = await prepareImage(png, 400, 'cover');
  assert.equal((await sharp(photo).metadata()).format, 'jpeg');
  const id = await imageStore.write('private', photo);
  await assert.rejects(imageStore.read('public', id), { statusCode: 503 });
  await assert.rejects(imageStore.write('private', photo, id), { statusCode: 503 });
  assert.deepEqual(await imageStore.read('private', id), photo);
  await imageStore.write('public', photo, id);
  await imageStore.remove('private', id);
  await imageStore.remove('private', id);
  await assert.rejects(imageStore.read('private', id), { statusCode: 503 });
  assert.deepEqual(await imageStore.read('public', id), photo);
  await assert.rejects(imageStore.read('public', '../private/' + id), { statusCode: 503 });

  process.env.NODE_ENV = 'production';
  assert.equal(enabled(), false);
});
