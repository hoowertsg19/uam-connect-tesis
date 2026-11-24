'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { getPrivacyPolicy, assertCurrentConsent } = require('../src/services/privacyPolicy');
const fixture = require('../scripts/test-privacy-env.cjs');
test('privacidad incompleta cierra registro sin publicar una versión aceptable', () => {
  for (const key of Object.keys(fixture)) {
    const env = { ...fixture, [key]: '', NODE_ENV: 'production' };
    assert.equal(getPrivacyPolicy(env).registrationAvailable, false, key);
    assert.throws(() => assertCurrentConsent({ consentAccepted: true, consentVersion: fixture.PRIVACY_POLICY_VERSION }, env), e => e.code === 'PRIVACY_NOT_READY');
  }
  assert.equal(getPrivacyPolicy({}).status, 'pending');
});
test('aviso aprobado proviene de configuración y exige aceptación expresa/versionada', () => {
  const env = { ...fixture, PRIVACY_POLICY_VERSION: 'beta-v2' };
  const policy = getPrivacyPolicy(env);
  assert.equal(policy.version, 'beta-v2');
  assert.equal(policy.content, fixture.PRIVACY_NOTICE_TEXT);
  assert.equal(policy.responsible, fixture.PRIVACY_RESPONSIBLE);
  assert.equal(policy.contact, fixture.PRIVACY_CONTACT_EMAIL);
  assert.equal(policy.retentionDays, 30);
  assert.throws(() => assertCurrentConsent({ consentAccepted: false, consentVersion: 'beta-v2' }, env), e => e.code === 'CONSENT_REQUIRED');
  assert.throws(() => assertCurrentConsent({ consentAccepted: true, consentVersion: 'beta-v1' }, env), e => e.code === 'CONSENT_OUTDATED');
  assert.doesNotThrow(() => assertCurrentConsent({ consentAccepted: true, consentVersion: 'beta-v2' }, env));
  assert.equal(getPrivacyPolicy({ ...env, NODE_ENV: 'production', FRONTEND_URL: 'http://example.invalid' }).registrationAvailable, false);
});
