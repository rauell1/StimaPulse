import { beforeAll, afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { writeDraftQuery, finishDraftQuery } from "./draft-persistence";
import { defaultDraft } from "./plan-draft";
const url=process.env.LOCAL_POSTGRES_URL;
describe.skipIf(!url || !/@(127\.0\.0\.1|localhost)(:\d+)?\//.test(url))("personal draft concurrency on PostgreSQL",()=>{
  const database=postgres(url ?? 'postgresql://unused:unused@localhost/unused',{max:15});
  const dialect=new PgDialect(), org=crypto.randomUUID(), foreign=crypto.randomUUID(), user=crypto.randomUUID(), other=crypto.randomUUID();
  const value={draft:defaultDraft(),name:'My draft',siteId:crypto.randomUUID(),step:0};
  async function execute(query:SQL,tx:typeof database|postgres.TransactionSql=database){const built=dialect.sqlToQuery(query);return tx.unsafe(built.sql,built.params as Parameters<typeof database.unsafe>[1]);}
  beforeAll(async()=>{await database`INSERT INTO organizations(id,name) VALUES(${org},'Draft fixture'),(${foreign},'Foreign fixture')`;
    await database`INSERT INTO organization_members(organization_id,auth_user_id,role) VALUES(${org},${user},'member'),(${org},${other},'member')`;});
  afterAll(async()=>{await database`DELETE FROM erasure_requests WHERE auth_user_id=${user}`;await database`DELETE FROM organizations WHERE id IN (${org},${foreign})`;await database.end();});
  it('admits a single initial writer and a single next revision under concurrent saves',async()=>{
    const key=`new:${value.siteId}`;
    const first=await Promise.all(Array.from({length:12},()=>execute(writeDraftQuery(org,user,key,0,value))));
    expect(first.filter(rows=>rows.length)).toHaveLength(1);
    expect((await database`SELECT value FROM assessment_drafts WHERE organization_id=${org} AND draft_key=${key}`)[0].value).toEqual(value);
    const next=await Promise.all(Array.from({length:12},(_,index)=>execute(writeDraftQuery(org,user,key,1,{...value,name:`Writer ${index}`}))));
    expect(next.filter(rows=>rows.length)).toHaveLength(1);
    expect((await database`SELECT revision FROM assessment_drafts WHERE organization_id=${org} AND auth_user_id=${user}`)[0].revision).toBe(2);
  });
  it('isolates users and organizations and rejects stale revisions',async()=>{
    const key=`new:${value.siteId}`;
    expect(await execute(writeDraftQuery(org,user,key,1,value))).toHaveLength(0);
    expect(await execute(writeDraftQuery(org,other,key,0,value))).toHaveLength(1);
    expect(await execute(writeDraftQuery(foreign,user,key,0,value))).toHaveLength(0);
  });
  it('fences in-flight saves after publication without losing the published marker',async()=>{
    const key=`scenario:${crypto.randomUUID()}`;
    await execute(writeDraftQuery(org,user,key,0,value));await execute(finishDraftQuery(org,user,key));
    expect(await execute(writeDraftQuery(org,user,key,1,value))).toHaveLength(0);
    expect((await database`SELECT value FROM assessment_drafts WHERE organization_id=${org} AND draft_key=${key}`)[0].value).toBeNull();
    expect(await execute(writeDraftQuery(org,user,key,2,value))).toHaveLength(1);
  });
  it('rolls a finished marker back when publication fails in the same transaction',async()=>{
    const key=`scenario:${crypto.randomUUID()}`;await execute(writeDraftQuery(org,user,key,0,value));
    await expect(database.begin(async tx=>{await execute(finishDraftQuery(org,user,key),tx);await tx`SELECT 1/0`;})).rejects.toThrow();
    expect((await database`SELECT value FROM assessment_drafts WHERE organization_id=${org} AND draft_key=${key}`)[0].value.name).toBe('My draft');
  });
  it('denies end-user SQL access to personal working copies',async()=>{
    await database.unsafe('GRANT SELECT,INSERT,UPDATE,DELETE ON assessment_drafts TO authenticated');
    const rows=await database.begin(async tx=>{await tx.unsafe('SET LOCAL ROLE authenticated');return tx`SELECT * FROM assessment_drafts`;});expect(rows).toHaveLength(0);
    await expect(database.begin(async tx=>{await tx.unsafe('SET LOCAL ROLE authenticated');await tx`INSERT INTO assessment_drafts(organization_id,auth_user_id,draft_key) VALUES(${org},${user},'forbidden')`;})).rejects.toThrow(/row-level security/);
  });
  it('refuses writes after account erasure starts',async()=>{
    await database`INSERT INTO erasure_requests(auth_user_id) VALUES(${user})`;
    expect(await execute(writeDraftQuery(org,user,`new:${crypto.randomUUID()}`,0,value))).toHaveLength(0);
  });
});
