import {execFileSync} from 'node:child_process';import {randomUUID} from 'node:crypto';import {pathToFileURL} from 'node:url';
export function restoreSource(container,database) {
  if(!/^stimapulse-[a-z0-9-]+-tests$/.test(container)||!['stima_launch_tests','stima_security'].includes(database)) throw new Error('Use a disposable StimaPulse test PostgreSQL container/database.');
  return {container,database};
}
export function databaseRestoreDrill(container,database) {
  restoreSource(container,database);
  const inspect=JSON.parse(execFileSync('docker',['inspect',container],{encoding:'utf8'}))[0];
  const bindings=inspect.NetworkSettings?.Ports?.['5432/tcp'];
  if(!Array.isArray(bindings)||!bindings.length||bindings.some(b=>b.HostIp!=='127.0.0.1')) throw new Error('Source PostgreSQL must be bound only to loopback.');
  const target='stima_restore_'+randomUUID().replaceAll('-',''),started=Date.now();let created=false;
  const sql=(db,query)=>execFileSync('docker',['exec',container,'psql','-U','postgres','-d',db,'-v','ON_ERROR_STOP=1','-At','-c',query],{encoding:'utf8',maxBuffer:16*1024*1024});
  const counts=db=>{
    const tables=JSON.parse(sql(db,"SELECT json_agg(tablename ORDER BY tablename) FROM pg_tables WHERE schemaname='public'"));
    return tables.map(table=>[table,Number(sql(db,`SELECT count(*) FROM public."${table.replaceAll('"','""')}"`))]);
  };
  try {
    const before=counts(database);
    const securityQuery="SELECT json_build_object('tables',(SELECT json_agg(t ORDER BY t.tablename) FROM (SELECT tablename,rowsecurity FROM pg_tables WHERE schemaname='public') t),'policies',(SELECT json_agg(p ORDER BY p.tablename,p.policyname) FROM pg_policies p WHERE schemaname='public'))";
    const security=sql(database,securityQuery);
    const ledger=sql(database,'SELECT hash FROM drizzle.__drizzle_migrations ORDER BY hash');
    const dump=execFileSync('docker',['exec',container,'pg_dump','-U','postgres','-d',database,'--format=custom','--no-owner'],{maxBuffer:128*1024*1024});
    sql('postgres',`CREATE DATABASE ${target}`);created=true;
    execFileSync('docker',['exec','-i',container,'pg_restore','-U','postgres','-d',target,'--exit-on-error','--no-owner'],{input:dump,maxBuffer:16*1024*1024});
    if(JSON.stringify(before)!==JSON.stringify(counts(target)) || ledger!==sql(target,'SELECT hash FROM drizzle.__drizzle_migrations ORDER BY hash')) throw new Error('Restore counts or migration ledger differ.');
    if(security!==sql(target,securityQuery)) throw new Error('Restored RLS policies differ.');
    const invalid=Number(sql(target,"SELECT count(*) FROM pg_constraint WHERE contype='f' AND NOT convalidated"));
    if(invalid) throw new Error('Restored foreign keys are not validated.');
    return {status:'verified',scope:'disposable local PostgreSQL only; not Neon point-in-time recovery',tables:before.length,elapsedMs:Date.now()-started};
  } finally {if(created) sql('postgres',`DROP DATABASE ${target} WITH (FORCE)`);}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {if(!process.argv.includes('--confirm-disposable-only')) throw new Error('Confirmation required');console.log(JSON.stringify(databaseRestoreDrill(process.env.RESTORE_TEST_CONTAINER||'',process.env.RESTORE_TEST_DATABASE||''),null,2));}
  catch {console.error('Local restore drill failed. Use an idle disposable test database and check Docker access. No production source is supported.');process.exitCode=1;}
}
