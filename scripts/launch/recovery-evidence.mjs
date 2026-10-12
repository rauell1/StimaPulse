import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { databaseRestoreDrill } from './database-restore-drill.mjs';
// This command only restores an explicitly named disposable local database.
try {
  const verification = databaseRestoreDrill(process.env.RESTORE_TEST_CONTAINER || '', process.env.RESTORE_TEST_DATABASE || '');
  const report = { ...verification, checkedAt: new Date().toISOString(), commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), worktreeDirty: Boolean(execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim()), remaining: ['Neon point-in-time recovery requires a separate test branch.', 'Blob restoration must be tested separately with the disposable-probe restore drill.', 'Keep independent backup copies and confirm retention and access controls.'] };
  await mkdir('launch-results', { recursive: true }); await writeFile('launch-results/database-recovery.json', JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2));
} catch { console.error('Disposable database recovery check failed. Set RESTORE_TEST_CONTAINER and RESTORE_TEST_DATABASE to an idle local test database. No production source is supported.'); process.exitCode = 1; }
