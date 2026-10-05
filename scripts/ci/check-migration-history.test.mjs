import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,mkdirSync,writeFileSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { changedMigrationFiles } from './check-migration-history.mjs';
test('allows a new migration but detects edits and deletion of historical SQL',()=>{
  const dir=mkdtempSync(`${tmpdir()}/stima-history-`);
  const git=(...args)=>execFileSync('git',args,{cwd:dir}).toString().trim();
  try {
    git('init','-q');git('config','user.name','Fixture');git('config','user.email','fixture@example.test');
    mkdirSync(`${dir}/drizzle`);writeFileSync(`${dir}/drizzle/0000_initial.sql`,'SELECT 1;\n');git('add','.');git('commit','-qm','initial');const base=git('rev-parse','HEAD');
    writeFileSync(`${dir}/drizzle/0001_new.sql`,'SELECT 2;\n');assert.deepEqual(changedMigrationFiles(base,dir),[]);
    writeFileSync(`${dir}/drizzle/0000_initial.sql`,'SELECT 3;\n');assert.deepEqual(changedMigrationFiles(base,dir),['drizzle/0000_initial.sql']);
    rmSync(`${dir}/drizzle/0000_initial.sql`);assert.deepEqual(changedMigrationFiles(base,dir),['drizzle/0000_initial.sql']);
    assert.throws(()=>changedMigrationFiles('HEAD; echo secret',dir));
  }finally{rmSync(dir,{recursive:true,force:true});}
});
