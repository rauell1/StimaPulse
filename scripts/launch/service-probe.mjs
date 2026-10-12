import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
/** Read-only checks. Dependency readiness never substitutes for customer acceptance. */
export async function probeServices(origin, expectedSha, request = fetch) {
  const base = new URL(origin);
  if (base.protocol !== 'https:' || base.username || base.password || base.pathname !== '/' || base.search || base.hash) throw new Error('Use an HTTPS application origin without credentials.');
  if (!/^[a-f0-9]{40}$/i.test(expectedSha)) throw new Error('A full expected Git revision is required.');
  const checks = [];
  for (const path of ['/api/health', '/api/ready']) {
    try {
      const response = await request(new URL(path, base), { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10_000) });
      const body = await response.json();
      const valid = path === '/api/health' ? body?.status === 'ok' : body?.status === 'ready' && body.checks?.database === 'ok' && body.checks?.environment === 'ok';
      checks.push({ name: path === '/api/health' ? 'liveness' : 'dependency_readiness', status: response.ok && valid ? 'passed' : 'failed', httpStatus: response.status });
      if (path === '/api/health') checks.push({ name: 'expected_deployment', status: response.ok && valid && body.commit === expectedSha ? 'passed' : 'failed' });
    } catch { checks.push({ name: path === '/api/health' ? 'liveness' : 'dependency_readiness', status: 'failed', reason: 'response_unavailable' }); }
  }
  return { status: checks.every(c => c.status === 'passed') ? 'verified' : 'attention_required', checkedAt: new Date().toISOString(), origin: base.origin, expectedSha, checks, scope: 'Read-only liveness, database/environment readiness and deployment revision. Authentication, scanner, scheduled jobs, provider delivery, capacity and customer journeys are not verified.' };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const report = await probeServices(process.env.PRODUCTION_URL || 'https://energymonitoringdashboard.vercel.app', process.env.EXPECTED_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim());
    report.worktreeDirty = Boolean(execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim());
    await mkdir('launch-results', { recursive: true }); await writeFile('launch-results/service-probe.json', JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2));
    if (report.status !== 'verified') process.exitCode = 1;
  } catch { console.error('Service verification failed. Check the HTTPS origin, expected revision and provider access.'); process.exitCode = 1; }
}
