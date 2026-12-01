import { afterAll,beforeAll,describe,expect,it,vi } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { PgDialect } from "drizzle-orm/pg-core";
import { sql, type SQL } from "drizzle-orm";
const url=process.env.LOCAL_POSTGRES_URL;
const local=Boolean(url && /@(127\.0\.0\.1|localhost)(:\d+)?\//.test(url));
const mocks=vi.hoisted(()=>({execute:vi.fn(),insert:vi.fn(),select:vi.fn(),update:vi.fn(),publish:vi.fn(),session:vi.fn(),env:{BACKGROUND_JOBS_MODE:'qstash',REPORT_ARTIFACTS_MODE:'off',QSTASH_TOKEN:'test',APP_BASE_URL:'https://example.test'}}));
vi.mock('@/db',()=>({db:()=>({execute:mocks.execute,insert:mocks.insert,select:mocks.select,update:mocks.update})}));
vi.mock('@/lib/config/env',()=>({serverEnv:()=>mocks.env}));
vi.mock('@upstash/qstash',()=>({Client:class {publishJSON=mocks.publish}}));
vi.mock('@/lib/auth',()=>({auth:{getSession:mocks.session}}));
import { processAuthoritativeRun } from '@/features/workspace/run-worker';
import { baseFixture } from '@/domain/engine/fixtures';
import { assumptionSets,calculationRuns,sites,scenarios } from '@/db/schema';
import { claimJob,finishJob,jobFence,outboxInsert,dispatchOutbox } from './outbox';
import { expireStalledRuns, terminateRun } from './run-recovery';
import { reserveAiBudget,settleAiBudget } from '@/lib/security/ai-budget';
import { usageReservationQuery } from '@/lib/security/reservations';
import { loadOperationsStatus } from '@/lib/operations/jobs';
import { loadFailedJobs } from '@/lib/operations/failed-jobs';
import { POST as retryJob } from '@/app/api/operations/jobs/retry/route';
describe.skipIf(!local)('durable jobs and atomic budgets on real PostgreSQL',()=>{
  const database=postgres(local?url!:'postgresql://unused:unused@localhost/unused',{max:25});
  const dialect=new PgDialect();
  const org=crypto.randomUUID(),other=crypto.randomUUID();
  const execute=async(q:SQL,connection:typeof database|postgres.TransactionSql=database)=>{
    const built=dialect.sqlToQuery(q);return connection.unsafe(built.sql,built.params as Parameters<typeof database.unsafe>[1]);
  };
  beforeAll(async()=>{
    await database`INSERT INTO organizations(id,name) VALUES (${org},'Reliability test'),(${other},'Foreign test')`;
    mocks.execute.mockImplementation(async(q:SQL)=>({rows:await execute(q)}));
    mocks.insert.mockImplementation((table:Parameters<ReturnType<typeof drizzle>['insert']>[0])=>drizzle(database).insert(table));
    const orm=drizzle(database);mocks.select.mockImplementation(orm.select.bind(orm));mocks.update.mockImplementation(orm.update.bind(orm));
    mocks.publish.mockResolvedValue({messageId:'fixture'});
    mocks.session.mockResolvedValue({data:{user:{id:'fixture-admin',email:'royokola3@gmail.com',emailVerified:true},session:{createdAt:new Date()}}});
  });
  afterAll(async()=>{await database`DELETE FROM organizations WHERE id IN (${org},${other})`;await database.end();});
  it('admits only one of twenty concurrent requests with one unit left',async()=>{
    const resource='concurrent';
    await execute(usageReservationQuery(org,crypto.randomUUID(),resource,49,50));
    const results=await Promise.allSettled(Array.from({length:20},()=>execute(usageReservationQuery(org,crypto.randomUUID(),resource,1,50))));
    expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
    expect((await database`SELECT used FROM usage_counters WHERE organization_id=${org} AND resource=${resource}`)[0].used).toBe(50);
    expect((await database`SELECT count(*)::int AS n FROM usage_reservations WHERE organization_id=${org} AND resource=${resource}`)[0].n).toBe(2);
  });
  it('does not double charge an idempotent request and isolates organizations',async()=>{
    const id=crypto.randomUUID();
    await Promise.all(Array.from({length:8},()=>execute(usageReservationQuery(org,id,'idempotent',1,1))));
    expect((await database`SELECT used FROM usage_counters WHERE organization_id=${org} AND resource='idempotent'`)[0].used).toBe(1);
    await execute(usageReservationQuery(other,crypto.randomUUID(),'idempotent',1,1));
  });
  it('rolls a reservation back with its failed business write',async()=>{
    const id=crypto.randomUUID();
    await expect(database.begin(async tx=>{await execute(usageReservationQuery(org,id,'rollback',1,5),tx);await tx`SELECT 1/0`;})).rejects.toThrow();
    expect(await database`SELECT id FROM usage_reservations WHERE id=${id}`).toHaveLength(0);
  });
  it('settles confirmed AI usage once without refunding an unknown call',async()=>{
    // Unmetered is the default billing mode, which stores no reservation.
    vi.stubEnv('AI_BILLING_MODE','metered');
    vi.stubEnv('AI_INPUT_MICROUSD_PER_MILLION_TOKENS','1000000');
    vi.stubEnv('AI_OUTPUT_MICROUSD_PER_MILLION_TOKENS','1000000');
    vi.stubEnv('AI_DAILY_BUDGET_MICROUSD','1000000');
    try {
      const reservation=await reserveAiBudget(org,1000,200);
      await settleAiBudget(reservation,{});
      expect((await database`SELECT units FROM usage_reservations WHERE id=${reservation.id}`)[0].units).toBe(reservation.maximum);
      await Promise.all(Array.from({length:8},()=>settleAiBudget(reservation,{inputTokens:10,outputTokens:5})));
      expect((await database`SELECT used FROM usage_counters WHERE organization_id=${org} AND resource='ai-microusd'`)[0].used).toBe(15);
    } finally {vi.unstubAllEnvs();}
  });
  it('bounds concurrent free NVIDIA attempts and keeps their quota after settlement',async()=>{
    vi.stubEnv('AI_BILLING_MODE','nvidia-free');
    vi.stubEnv('AI_DAILY_REQUEST_LIMIT','2');
    try {
      const attempts=await Promise.allSettled(Array.from({length:10},()=>reserveAiBudget(org,100,100)));
      const admitted=attempts.filter((r):r is PromiseFulfilledResult<Awaited<ReturnType<typeof reserveAiBudget>>>=>r.status==='fulfilled');
      expect(admitted).toHaveLength(2);
      await Promise.all(admitted.map(r=>settleAiBudget(r.value,{inputTokens:10,outputTokens:5})));
      expect((await database`SELECT used FROM usage_counters WHERE organization_id=${org} AND resource='ai-free-requests'`)[0].used).toBe(2);
      expect((await database`SELECT count(*)::int AS n FROM usage_reservations WHERE organization_id=${org} AND resource='ai-free-requests'`)[0].n).toBe(2);
      await expect(reserveAiBudget(org,100,100)).rejects.toThrow();
      await expect(reserveAiBudget(other,100,100)).resolves.toHaveProperty('resource','ai-free-requests');
    } finally {vi.unstubAllEnvs();}
  });
  it('claims once and fences a stale worker after lease recovery',async()=>{
    const id=crypto.randomUUID();await outboxInsert('optimization-study',id,org);
    const claims=await Promise.all(Array.from({length:10},()=>claimJob('optimization-study',id)));
    const first=claims.find(Boolean)!;expect(claims.filter(Boolean)).toHaveLength(1);
    await database`UPDATE job_outbox SET lease_until=now()-interval '1 second' WHERE entity_id=${id}`;
    const second=(await claimJob('optimization-study',id))!;expect(second).not.toBe(first);
    expect((await execute(sql`SELECT ${jobFence('optimization-study',id,first)} AS owns`))[0].owns).toBe(false);
    await finishJob('optimization-study',id,first,true);
    expect((await database`SELECT state FROM job_outbox WHERE entity_id=${id}`)[0].state).toBe('running');
    await finishJob('optimization-study',id,second,true);
  });
  it('preserves execution retry backoff under repeated refresh or callback delivery',async()=>{
    const id=crypto.randomUUID();await outboxInsert('optimization-study',id,org);
    const first=(await claimJob('optimization-study',id))!;
    await finishJob('optimization-study',id,first,false);
    const early=await Promise.all(Array.from({length:10},()=>claimJob('optimization-study',id)));
    expect(early.every(attempt=>attempt===null)).toBe(true);
    expect((await database`SELECT attempts FROM job_outbox WHERE entity_id=${id}`)[0].attempts).toBe(1);
    await database`UPDATE job_outbox SET next_attempt_at=now()-interval '1 second' WHERE entity_id=${id}`;
    const retry=(await claimJob('optimization-study',id))!;expect(retry).toBeTruthy();
    await finishJob('optimization-study',id,retry,true);
  });
  it('allows first execution after publication schedules its delivery watchdog',async()=>{
    const id=crypto.randomUUID();await outboxInsert('optimization-study',id,org);
    await database`UPDATE job_outbox SET state='dispatched',next_attempt_at=now()+interval '5 minutes' WHERE entity_id=${id}`;
    const first=(await claimJob('optimization-study',id))!;expect(first).toBeTruthy();
    await finishJob('optimization-study',id,first,true);
  });
  it('keeps failed publication recoverable and records later acknowledgement',async()=>{
    const id=crypto.randomUUID();await outboxInsert('authoritative-run',id,org);
    mocks.publish.mockRejectedValue(new Error('provider unavailable'));
    expect((await dispatchOutbox()).failed).toBeGreaterThan(0);
    expect((await database`SELECT state FROM job_outbox WHERE entity_id=${id}`)[0].state).toBe('pending');
    await database`UPDATE job_outbox SET next_attempt_at=now() WHERE entity_id=${id}`;
    mocks.publish.mockResolvedValue({messageId:'recovered'});
    expect((await dispatchOutbox()).published).toBeGreaterThan(0);
    expect((await database`SELECT state FROM job_outbox WHERE entity_id=${id}`)[0].state).toBe('dispatched');
    await database`UPDATE job_outbox SET state='succeeded' WHERE entity_id=${id}`;
  });
  it('persists an authoritative result and its event once under duplicate delivery',async()=>{
    const site=crypto.randomUUID(),scenario=crypto.randomUUID(),assumption=crypto.randomUUID(),run=crypto.randomUUID();
    const orm=drizzle(database);
    await orm.insert(sites).values({id:site,organizationId:org,name:'Fixture site',countryCode:'KE',timezone:'Africa/Nairobi'});
    await orm.insert(scenarios).values({id:scenario,siteId:site,name:'Fixture scenario'});
    const inputs=baseFixture();inputs.tariff.evidence={sourceUrl:'https://example.test/invoice',reviewedBy:'fixture',reviewedAt:new Date().toISOString().slice(0,10),effectiveFrom:'2026-01-01',effectiveTo:'2099-01-01'};
    await orm.insert(assumptionSets).values({id:assumption,scenarioId:scenario,version:1,schemaVersion:inputs.schemaVersion,data:{previewInputs:inputs},createdBy:'fixture'});
    await orm.insert(calculationRuns).values({id:run,scenarioId:scenario,assumptionSetId:assumption,engineName:'fixture',engineVersion:'fixture',schemaVersion:inputs.schemaVersion,authority:'authoritative',inputs,requestedBy:'fixture'});
    await outboxInsert('authoritative-run',run,org);
    const results=await Promise.all([processAuthoritativeRun(run),processAuthoritativeRun(run)]);
    expect(results.filter(r=>r.status==='succeeded')).toHaveLength(1);
    const [stored]=await database`SELECT status,outputs FROM calculation_runs WHERE id=${run}`;
    expect(stored.status).toBe('succeeded');expect(stored.outputs.annual.metadata.authority).toBe('authoritative');
    expect((await database`SELECT count(*)::int AS n FROM calculation_run_events WHERE run_id=${run} AND event_type='succeeded'`)[0].n).toBe(1);
  });
  it('keeps quota/outbox internals inaccessible to end-user SQL roles',async()=>{
    await database.unsafe('GRANT USAGE ON SCHEMA public TO authenticated; GRANT SELECT, INSERT, UPDATE, DELETE ON job_outbox,usage_counters,usage_reservations,erasure_requests,consent_receipts TO authenticated');
    await database.begin(async tx=>{
      await tx.unsafe('SET LOCAL ROLE authenticated');
      expect(await tx`SELECT * FROM usage_counters`).toHaveLength(0);
      expect(await tx`SELECT * FROM job_outbox`).toHaveLength(0);
      expect(await tx`SELECT * FROM erasure_requests`).toHaveLength(0);
    });
    await expect(database.begin(async tx=>{await tx.unsafe('SET LOCAL ROLE authenticated');await tx`INSERT INTO usage_counters(organization_id,resource,"window",used) VALUES (${org},'forged','2026-10-05',0)`;})).rejects.toThrow();
  });
  async function queuedRun(owner = org, ageMinutes = 20, withJob = true) {
    const site=crypto.randomUUID(),scenario=crypto.randomUUID(),assumption=crypto.randomUUID(),run=crypto.randomUUID();
    const orm=drizzle(database),inputs=baseFixture();
    await orm.insert(sites).values({id:site,organizationId:owner,name:`Recovery site ${site}`,countryCode:'KE',timezone:'Africa/Nairobi'});
    await orm.insert(scenarios).values({id:scenario,siteId:site,name:'Recovery scenario'});
    await orm.insert(assumptionSets).values({id:assumption,scenarioId:scenario,version:1,schemaVersion:inputs.schemaVersion,data:{previewInputs:inputs},createdBy:'fixture'});
    await orm.insert(calculationRuns).values({id:run,scenarioId:scenario,assumptionSetId:assumption,engineName:'fixture',engineVersion:'fixture',schemaVersion:inputs.schemaVersion,authority:'authoritative',inputs,requestedBy:'fixture',createdAt:new Date(Date.now()-ageMinutes*60_000)});
    if(withJob) { await outboxInsert('authoritative-run',run,owner); await database`UPDATE job_outbox SET created_at=now()-${ageMinutes}*interval '1 minute' WHERE entity_id=${run}`; }
    return {run,scenario};
  }
  it('expires never-started jobs while preserving fresh, leased and other-tenant runs',async()=>{
    const expired=await queuedRun(),fresh=await queuedRun(org,1),active=await queuedRun(),foreign=await queuedRun(other);
    await claimJob('authoritative-run',active.run);
    expect(await expireStalledRuns(org,expired.scenario)).toBe(1);
    expect((await database`SELECT status FROM calculation_runs WHERE id=${expired.run}`)[0].status).toBe('failed');
    for(const fixture of [fresh,active,foreign]) expect((await database`SELECT status FROM calculation_runs WHERE id=${fixture.run}`)[0].status).toBe('queued');
    expect(await expireStalledRuns(org,active.scenario)).toBe(0);
    expect(await expireStalledRuns(org,foreign.scenario)).toBe(0);
    expect((await database`SELECT state FROM job_outbox WHERE entity_id=${expired.run}`)[0].state).toBe('failed');
  });
  it('closes terminal delivery intent without republishing completed runs or interrupting live leases',async()=>{
    const completed=await queuedRun(org,1),cancelled=await queuedRun(org,1),failed=await queuedRun(org,1),leased=await queuedRun(org,1);
    await claimJob('authoritative-run',leased.run);
    await database`UPDATE calculation_runs SET status='succeeded' WHERE id IN (${completed.run},${leased.run})`;
    await database`UPDATE calculation_runs SET status='cancelled' WHERE id=${cancelled.run}`;
    await database`UPDATE calculation_runs SET status='failed' WHERE id=${failed.run}`;
    const orphan=crypto.randomUUID(); await outboxInsert('optimization-study',orphan,org);
    await database`UPDATE job_outbox SET created_at=now()-interval '1 day' WHERE entity_id=${orphan}`;
    const calls=mocks.publish.mock.calls.length;
    await dispatchOutbox();
    for(const fixture of [completed,cancelled]) expect((await database`SELECT state FROM job_outbox WHERE entity_id=${fixture.run}`)[0].state).toBe('succeeded');
    for(const id of [failed.run,orphan]) expect((await database`SELECT state FROM job_outbox WHERE entity_id=${id}`)[0].state).toBe('failed');
    expect((await database`SELECT state FROM job_outbox WHERE entity_id=${leased.run}`)[0].state).toBe('running');
    const republished=mocks.publish.mock.calls.slice(calls).map(call=>call[0].body.runId ?? call[0].body.studyId);
    for(const id of [completed.run,cancelled.run,failed.run,leased.run,orphan]) expect(republished).not.toContain(id);
  });
  it('expires abandoned studies while preserving recently retried studies and active leases',async()=>{
    const fixture=await queuedRun(org,1);
    const ids=[crypto.randomUUID(),crypto.randomUUID(),crypto.randomUUID()];
    for(const id of ids) {
      await database`INSERT INTO optimization_studies(id,organization_id,scenario_id,objective,problem,requested_by,updated_at)
        VALUES(${id},${org},${fixture.scenario},'cost','{}','fixture',now()-interval '1 day')`;
      await outboxInsert('optimization-study',id,org);
      await database`UPDATE job_outbox SET created_at=now()-interval '1 day' WHERE entity_id=${id}`;
    }
    await claimJob('optimization-study',ids[1]);
    await database`UPDATE optimization_studies SET updated_at=now() WHERE id=${ids[2]}`;
    await dispatchOutbox();
    expect((await database`SELECT status FROM optimization_studies WHERE id=${ids[0]}`)[0].status).toBe('failed');
    expect((await database`SELECT state FROM job_outbox WHERE entity_id=${ids[0]}`)[0].state).toBe('failed');
    for(const id of ids.slice(1)) expect((await database`SELECT status FROM optimization_studies WHERE id=${id}`)[0].status).toBe('queued');
  });
  it('preserves in-flight publication leases during stale recovery',async()=>{
    const run=await queuedRun();
    await database`UPDATE job_outbox SET dispatch_lease_until=now()+interval '1 minute' WHERE entity_id=${run.run}`;
    expect(await expireStalledRuns(org,run.scenario)).toBe(0);
    const study=crypto.randomUUID();
    await database`INSERT INTO optimization_studies(id,organization_id,scenario_id,objective,problem,requested_by,updated_at)
      VALUES(${study},${org},${run.scenario},'cost','{}','fixture',now()-interval '1 day')`;
    await outboxInsert('optimization-study',study,org);
    await database`UPDATE job_outbox SET created_at=now()-interval '1 day',dispatch_lease_until=now()+interval '1 minute' WHERE entity_id=${study}`;
    await dispatchOutbox();
    for(const id of [run.run,study]) expect((await database`SELECT state FROM job_outbox WHERE entity_id=${id}`)[0].state).toBe('pending');
    expect((await database`SELECT status FROM optimization_studies WHERE id=${study}`)[0].status).toBe('queued');
  });
  it('publishes an explicit admin retry with a fresh QStash deduplication ID',async()=>{
    const fixture=await queuedRun(org,1);
    await database`UPDATE job_outbox SET next_attempt_at=now()-interval '1 day' WHERE entity_id=${fixture.run}`;
    await dispatchOutbox();
    const job=(await database`SELECT id,dispatch_attempts FROM job_outbox WHERE entity_id=${fixture.run}`)[0];
    expect(job.dispatch_attempts).toBeGreaterThan(0);
    const oldId=`${job.id}-${job.dispatch_attempts}`;
    await database`UPDATE job_outbox SET state='failed' WHERE id=${job.id}`;
    await database`UPDATE calculation_runs SET status='failed' WHERE id=${fixture.run}`;
    const response=await retryJob(new Request('https://example.test/api/operations/jobs/retry',{method:'POST',headers:{Origin:'https://example.test','Content-Type':'application/json'},body:JSON.stringify({id:job.id})}));
    expect(response.status).toBe(200);
    const calls=mocks.publish.mock.calls.length;
    await dispatchOutbox();
    const publication=mocks.publish.mock.calls.slice(calls).find(call=>call[0].body.runId===fixture.run);
    expect(publication).toBeTruthy();
    expect(publication![0].deduplicationId).not.toBe(oldId);
  });
  it('closes stale failed deliveries only when their record is independently completed',async()=>{
    const completed=await queuedRun(org,1),cancelled=await queuedRun(org,1),failed=await queuedRun(org,1);
    for(const fixture of [completed,cancelled,failed]) await database`UPDATE job_outbox SET state='failed' WHERE entity_id=${fixture.run}`;
    await database`UPDATE calculation_runs SET status='succeeded' WHERE id=${completed.run}`;
    await database`UPDATE calculation_runs SET status='cancelled' WHERE id=${cancelled.run}`;
    await database`UPDATE calculation_runs SET status='failed' WHERE id=${failed.run}`;
    await dispatchOutbox();
    for(const fixture of [completed,cancelled]) expect((await database`SELECT state FROM job_outbox WHERE entity_id=${fixture.run}`)[0].state).toBe('succeeded');
    expect((await database`SELECT state FROM job_outbox WHERE entity_id=${failed.run}`)[0].state).toBe('failed');
  });
  it('measures queued age from an explicit retry, without refreshing other stalled jobs',async()=>{
    const fresh=await queuedRun();
    await database`UPDATE job_outbox SET state='failed' WHERE entity_id=${fresh.run}`;
    await database`UPDATE calculation_runs SET status='failed' WHERE id=${fresh.run}`;
    const job=(await database`SELECT id FROM job_outbox WHERE entity_id=${fresh.run}`)[0];
    const response=await retryJob(new Request('https://example.test/api/operations/jobs/retry',{method:'POST',headers:{Origin:'https://example.test','Content-Type':'application/json'},body:JSON.stringify({id:job.id})}));
    expect(response.status).toBe(200);
    // Isolate this fixture's monitoring query from earlier test jobs.
    await database`UPDATE job_outbox SET state='succeeded' WHERE organization_id IN (${org},${other}) AND id<>${job.id}`;
    expect(Number((await loadOperationsStatus()).jobs.oldest_seconds)).toBeLessThan(5);
    const stalled=await queuedRun();
    expect(Number((await loadOperationsStatus()).jobs.oldest_seconds)).toBeGreaterThanOrEqual(1199);
    await database`UPDATE job_outbox SET state='succeeded' WHERE entity_id=${stalled.run}`;
    await database`UPDATE platform_audit_events SET created_at=now()-interval '10 minutes' WHERE metadata->>'jobId'=${job.id}`;
    await database`UPDATE job_outbox SET updated_at=now(),next_attempt_at=now()+interval '1 minute' WHERE id=${job.id}`;
    expect(Number((await loadOperationsStatus()).jobs.oldest_seconds)).toBeGreaterThanOrEqual(599);
  });
  it('lists a failed run and permits an audited retry with a fresh deadline',async()=>{
    const fixture=await queuedRun();
    await database`UPDATE job_outbox SET state='failed',attempts=5 WHERE entity_id=${fixture.run}`;
    await database`UPDATE calculation_runs SET status='failed',failure_code='execution-interrupted' WHERE id=${fixture.run}`;
    const detail=(await loadFailedJobs()).find(job=>job.entityId===fixture.run);
    expect(detail).toMatchObject({retryable:true,failureCode:'execution-interrupted',attempts:5});
    const response=await retryJob(new Request('https://example.test/api/operations/jobs/retry',{method:'POST',headers:{Origin:'https://example.test','Content-Type':'application/json'},body:JSON.stringify({id:detail!.id})}));
    expect(response.status).toBe(200);
    expect(await expireStalledRuns(org,fixture.scenario)).toBe(0);
    expect((await database`SELECT state,attempts FROM job_outbox WHERE id=${detail!.id}`)[0]).toMatchObject({state:'pending',attempts:0});
    expect((await database`SELECT action FROM platform_audit_events WHERE metadata->>'jobId'=${detail!.id} ORDER BY created_at DESC LIMIT 1`)[0].action).toBe('job.retry');
  });
  it('refuses retries of completed runs, deleted projects and orphan records',async()=>{
    for(const mode of ['completed','deleted','orphan']) {
      const fixture=await queuedRun(org,1);
      await database`UPDATE job_outbox SET state='failed' WHERE entity_id=${fixture.run}`;
      await database`UPDATE calculation_runs SET status=${mode==='completed'?'succeeded':'failed'} WHERE id=${fixture.run}`;
      if(mode==='deleted') await database`UPDATE scenarios SET deleted_at=now() WHERE id=${fixture.scenario}`;
      if(mode==='orphan') await database`DELETE FROM calculation_runs WHERE id=${fixture.run}`;
      const detail=(await loadFailedJobs()).find(job=>job.entityId===fixture.run)!;
      expect(detail.retryable).toBe(false);
      const response=await retryJob(new Request('https://example.test/api/operations/jobs/retry',{method:'POST',headers:{Origin:'https://example.test','Content-Type':'application/json'},body:JSON.stringify({id:detail.id})}));
      expect(response.status).toBe(409);
      expect((await database`SELECT state FROM job_outbox WHERE id=${detail.id}`)[0].state).toBe('failed');
    }
  });
  it('recovers old orphan runs but gives an explicitly retried run a fresh deadline',async()=>{
    const orphan=await queuedRun(org,20,false),retry=await queuedRun();
    await database`INSERT INTO calculation_run_events(run_id,sequence,event_type) VALUES(${retry.run},100,'retry-requested')`;
    expect(await expireStalledRuns(org,orphan.scenario)).toBe(1);
    expect(await expireStalledRuns(org,retry.scenario)).toBe(0);
    expect((await database`SELECT status FROM calculation_runs WHERE id=${retry.run}`)[0].status).toBe('queued');
  });
  it('atomically cancels and audits a leased run and fences its old worker',async()=>{
    const fixture=await queuedRun(org,1),attempt=(await claimJob('authoritative-run',fixture.run))!;
    expect(await terminateRun(other,fixture.run,'cancelled','fixture-user')).toBe(false);
    expect(await terminateRun(org,fixture.run,'cancelled','fixture-user')).toBe(true);
    expect((await execute(sql`SELECT ${jobFence('authoritative-run',fixture.run,attempt)} AS owns`))[0].owns).toBe(false);
    await finishJob('authoritative-run',fixture.run,attempt,false);
    expect((await database`SELECT state FROM job_outbox WHERE entity_id=${fixture.run}`)[0].state).toBe('succeeded');
    expect((await database`SELECT status FROM calculation_runs WHERE id=${fixture.run}`)[0].status).toBe('cancelled');
    expect((await database`SELECT count(*)::int AS n FROM audit_events WHERE subject_id=${fixture.run} AND action='run.cancel'`)[0].n).toBe(1);
  });
  it('appends running and success events after a recovered run is retried',async()=>{
    const fixture=await queuedRun();
    const inputs=baseFixture();
    inputs.tariff.evidence={sourceUrl:'https://example.test/invoice',reviewedBy:'fixture',reviewedAt:new Date().toISOString().slice(0,10),effectiveFrom:'2026-01-01',effectiveTo:'2099-01-01'};
    await drizzle(database).update(calculationRuns).set({inputs}).where(sql`id=${fixture.run}::uuid`);
    await expireStalledRuns(org,fixture.scenario);
    await database`UPDATE job_outbox SET state='pending',attempts=0 WHERE entity_id=${fixture.run}`;
    await database`UPDATE calculation_runs SET status='queued',completed_at=NULL WHERE id=${fixture.run}`;
    await database`INSERT INTO calculation_run_events(run_id,sequence,event_type) VALUES(${fixture.run},101,'retry-requested')`;
    expect((await processAuthoritativeRun(fixture.run)).status).toBe('succeeded');
    const events=await database`SELECT sequence,event_type FROM calculation_run_events WHERE run_id=${fixture.run} ORDER BY sequence`;
    expect(events.map(e=>e.event_type)).toEqual(['failed','retry-requested','running','succeeded']);
    expect(events.map(e=>e.sequence)).toEqual([100,101,102,103]);
  });
  it('refuses claims when the organization is fenced for erasure',async()=>{
    const id=crypto.randomUUID();await outboxInsert('optimization-study',id,other);
    await database`UPDATE organizations SET deleted_at=now() WHERE id=${other}`;
    expect(await claimJob('optimization-study',id)).toBeNull();
  });
});
