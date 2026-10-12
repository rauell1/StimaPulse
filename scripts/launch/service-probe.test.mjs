import { test } from 'node:test'; import assert from 'node:assert/strict'; import { probeServices } from './service-probe.mjs';
const sha = 'a'.repeat(40);
const response = data => ({ ok: true, status: 200, json: async () => data });
test('checks actual readiness and exact deployed revision independently', async () => {
  const request = async url => response(url.pathname === '/api/health' ? { status: 'ok', commit: sha } : { status: 'ready', checks: { environment: 'ok', database: 'ok' } });
  assert.equal((await probeServices('https://example.test', sha, request)).status, 'verified');
  const mismatch = await probeServices('https://example.test', 'b'.repeat(40), request); assert.equal(mismatch.status, 'attention_required');
  assert.equal(mismatch.checks.find(c => c.name === 'expected_deployment').status, 'failed');
});
test('fails closed on liveness-only responses and network failure', async () => {
  assert.equal((await probeServices('https://example.test', sha, async () => response({ status: 'ok', commit: sha }))).status, 'attention_required');
  const result = await probeServices('https://example.test', sha, async () => { throw new Error('secret'); }); assert.equal(result.status, 'attention_required'); assert.ok(!JSON.stringify(result).includes('secret'));
});
test('rejects origins containing credentials and invalid expected revisions', async () => {
  await assert.rejects(probeServices('https://user:secret@example.test', sha)); await assert.rejects(probeServices('https://example.test', 'not-a-commit')); await assert.rejects(probeServices('http://example.test', sha));
});
