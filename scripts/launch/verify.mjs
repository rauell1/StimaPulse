import {spawn} from 'node:child_process';import {mkdir,writeFile} from 'node:fs/promises';import {execFileSync} from 'node:child_process';
const stages=['lint','typecheck','test','test:scripts','audit:release','build:ci'];
const report={startedAt:new Date().toISOString(),commit:execFileSync('git',['rev-parse','HEAD']).toString().trim(),worktreeDirty:Boolean(execFileSync('git',['status','--porcelain']).toString().trim()),status:'running',checks:[],outsideScope:['Authenticated customer journeys require isolated E2E credentials.','Database integration/RLS checks require a disposable database.','Local capacity and restore drills are separate commands.','Provider quotas, scanner availability and GitHub billing require operator verification.']};
const environment={...process.env,NEXT_TELEMETRY_DISABLED:'1',NEON_AUTH_BASE_URL:'https://launch-placeholder.example',NEON_AUTH_COOKIE_SECRET:'launch-placeholder-secret-at-least-32-characters',DATABASE_URL:'postgresql://unused:unused@127.0.0.1:1/launch_placeholder',UPSTASH_REDIS_REST_URL:'https://launch-placeholder.example',UPSTASH_REDIS_REST_TOKEN:'launch-placeholder-token'};
// No private provider/database integration is implicit in the portable code gate.
for(const key of ['TEST_DATABASE_URL','LOCAL_POSTGRES_URL','ACCESS_INVITES_TEST_DATABASE_URL','ERASURE_TEST_DATABASE_URL']) delete environment[key];
const output='launch-results/code-checks.json';await mkdir('launch-results',{recursive:true});
try {
  if(!process.env.npm_execpath) throw new Error('Run using npm run verify:launch.');
  for(const stage of stages) {
    const started=Date.now();const exitCode=await new Promise(resolve=>{const child=spawn(process.execPath,[process.env.npm_execpath,'run',stage,...(stage==='build:ci' && process.env.LAUNCH_BUILD_WEBPACK==='true'?['--','--webpack']:[])],{stdio:'inherit',env:environment});child.on('error',()=>resolve(-1));child.on('exit',code=>resolve(code??-1));});
    report.checks.push({stage,status:exitCode===0?'passed':'failed',exitCode,elapsedMs:Date.now()-started});
    if(exitCode!==0) {report.status='failed';process.exitCode=1;break;}
  }
  if(report.status==='running') report.status='code_checks_passed';
} catch {report.status='failed';process.exitCode=1;console.error('Launch verification failed before completion.');}
finally {report.finishedAt=new Date().toISOString();await writeFile(output,JSON.stringify(report,null,2));console.log(`Code-check evidence: ${output}. Production acceptance remains separate.`);}
