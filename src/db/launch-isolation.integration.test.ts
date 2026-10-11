import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
const url=process.env.LOCAL_POSTGRES_URL;
const local=Boolean(url && /@(127\.0\.0\.1|localhost)(:\d+)?\//.test(url));
describe.skipIf(!local)("launch records under a real non-bypass tenant role",()=>{
  const p=postgres(local?url!:"postgresql://unused:unused@localhost/unused",{max:4});
  const orgs=[crypto.randomUUID(),crypto.randomUUID()],user=`launch-${crypto.randomUUID()}`,viewer=`viewer-${crypto.randomUUID()}`;
  const sites=orgs.map(()=>crypto.randomUUID()),scenarios=orgs.map(()=>crypto.randomUUID()),runs=orgs.map(()=>crypto.randomUUID());
  beforeAll(async()=>{
    expect((await p`SELECT rolbypassrls FROM pg_roles WHERE rolname='authenticated'`)[0].rolbypassrls).toBe(false);
    await p.unsafe('GRANT USAGE ON SCHEMA public, auth TO authenticated; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated');
    for(let i=0;i<2;i++) {
      await p`INSERT INTO organizations(id,name) VALUES(${orgs[i]},'Launch isolation fixture')`;
      await p`INSERT INTO sites(id,organization_id,name,country_code,timezone) VALUES(${sites[i]},${orgs[i]},'Fixture','KE','Africa/Nairobi')`;
      await p`INSERT INTO scenarios(id,site_id,name) VALUES(${scenarios[i]},${sites[i]},'Fixture')`;
      const assumption=crypto.randomUUID();
      await p`INSERT INTO assumption_sets(id,scenario_id,version,schema_version,data,created_by) VALUES(${assumption},${scenarios[i]},1,'fixture','{}','fixture')`;
      await p`INSERT INTO calculation_runs(id,scenario_id,assumption_set_id,engine_name,engine_version,schema_version,authority,inputs,requested_by) VALUES(${runs[i]},${scenarios[i]},${assumption},'fixture','fixture','fixture','authoritative','{}','fixture')`;
      await p`INSERT INTO calculation_run_events(run_id,sequence,event_type) VALUES(${runs[i]},1,'queued')`;
      await p`INSERT INTO uploaded_assets(organization_id,object_key,file_name,content_type,byte_size,uploaded_by) VALUES(${orgs[i]},${`fixture/${crypto.randomUUID()}`},'fixture.pdf','application/pdf',10,'fixture')`;
      await p`INSERT INTO generated_reports(organization_id,calculation_run_id,format,requested_by) VALUES(${orgs[i]},${runs[i]},'json','fixture')`;
      await p`INSERT INTO audit_events(organization_id,auth_user_id,action,subject_type) VALUES(${orgs[i]},'fixture','fixture','fixture')`;
    }
    await p`INSERT INTO organization_members(organization_id,auth_user_id,role) VALUES(${orgs[0]},${user},'owner'),(${orgs[0]},${viewer},'viewer')`;
  });
  afterAll(async()=>{await p`DELETE FROM organizations WHERE id=ANY(${orgs}::uuid[])`;await p.end();});
  const as=(id:string,run:(tx:postgres.TransactionSql)=>Promise<void>)=>p.begin(async tx=>{await tx.unsafe('SET LOCAL ROLE authenticated');await tx`SELECT set_config('test.auth_user',${id},true)`;await run(tx);});
  it("owners and viewers read only their workspace's files, inputs, runs, progress and reports",async()=>{
    for(const identity of [user,viewer]) await as(identity,async tx=>{
      for(const table of ['uploaded_assets','generated_reports','audit_events']) expect(await tx.unsafe(`SELECT id FROM ${table} WHERE organization_id=ANY($1::uuid[])`,[orgs])).toHaveLength(1);
      for(const table of ['assumption_sets','calculation_runs']) expect(await tx.unsafe(`SELECT id FROM ${table} WHERE scenario_id=ANY($1::uuid[])`,[scenarios])).toHaveLength(1);
      expect(await tx`SELECT id FROM scenarios WHERE id=ANY(${scenarios}::uuid[])`).toHaveLength(1);
      expect(await tx`SELECT id FROM calculation_run_events WHERE run_id=ANY(${runs}::uuid[])`).toHaveLength(1);
    });
  });
  it("outsiders cannot read tenant records",async()=>{await as('outsider-'+user,async tx=>{expect(await tx`SELECT id FROM uploaded_assets WHERE organization_id=ANY(${orgs}::uuid[])`).toHaveLength(0);expect(await tx`SELECT id FROM calculation_runs WHERE id=ANY(${runs}::uuid[])`).toHaveLength(0);});});
  it("even owners cannot forge scanner results or edit server-owned calculations directly",async()=>{
    await as(user,async tx=>{expect(await tx`UPDATE uploaded_assets SET scan_status='clean' WHERE organization_id=${orgs[0]} RETURNING id`).toHaveLength(0);expect(await tx`UPDATE scenarios SET name='forged' WHERE id=${scenarios[0]} RETURNING id`).toHaveLength(0);expect(await tx`UPDATE calculation_runs SET status='succeeded' WHERE id=${runs[0]} RETURNING id`).toHaveLength(0);});
    await expect(as(user,async tx=>{await tx`INSERT INTO uploaded_assets(organization_id,object_key,file_name,content_type,byte_size,uploaded_by,scan_status) VALUES(${orgs[0]},${`forged/${crypto.randomUUID()}`},'forged.pdf','application/pdf',10,${user},'clean')`;})).rejects.toThrow(/row-level security/);
  });
  it("platform audit, identity mappings and operational records stay server-only",async()=>{await as(user,async tx=>{for(const table of ['platform_audit_events','v1_identity_map','operational_heartbeats','api_usage','system_alerts','email_subscribers','waitlist_entries','contact_requests','mpesa_auth_tokens','mpesa_b2c_requests']) expect(await tx.unsafe(`SELECT * FROM ${table}`)).toHaveLength(0);});});
});
