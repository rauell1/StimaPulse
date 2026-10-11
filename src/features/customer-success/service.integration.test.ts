import {beforeAll,beforeEach,afterEach,afterAll,describe,it,expect,vi} from "vitest";
import postgres from "postgres";
import {PgDialect} from "drizzle-orm/pg-core";
import {type SQL} from "drizzle-orm";
const url=process.env.LOCAL_POSTGRES_URL; const local=Boolean(url && /@(127\.0\.0\.1|localhost)(:\d+)?\//.test(url));
const mocks=vi.hoisted(()=>({execute:vi.fn(),batch:vi.fn(),send:vi.fn()}));
vi.mock("@/db",()=>({db:()=>({execute:mocks.execute,batch:mocks.batch})}));
vi.mock("@/lib/email/client",()=>({sendEmail:mocks.send}));
import {inviteTeammate,resendTeamInvite,acceptTeamInvite,revokeTeamInvite,changeTeammate,createSupportTicket} from "./service";
import {paymentReceiptForUser} from "@/lib/billing/receipt";
import {queuePlanRenewals} from "@/lib/billing/renewals";
import {dispatchPlanNotifications} from "@/lib/billing/notifications";

describe.skipIf(!local)("customer workflows on disposable PostgreSQL",()=>{
 const database=postgres(local?url!:"postgresql://unused:unused@localhost/unused",{max:10}); const dialect=new PgDialect();
 const execute=async(query:SQL,connection:typeof database|postgres.TransactionSql=database)=>{const built=dialect.sqlToQuery(query);return connection.unsafe(built.sql,built.params as Parameters<typeof database.unsafe>[1]);};
 let org:string,foreign:string,owner:string,admin:string,member:string,recipient:string,outsider:string;
 const email=(id:string)=>`${id}@example.test`;
 beforeAll(async()=>{
  await database.unsafe('CREATE SCHEMA IF NOT EXISTS neon_auth; CREATE TABLE IF NOT EXISTS neon_auth."user" (id uuid PRIMARY KEY,email text NOT NULL,"emailVerified" boolean NOT NULL DEFAULT false)');
  // Lazy handles model Neon HTTP batching: none of the SQL runs outside the transaction.
  mocks.execute.mockImplementation((query:SQL)=>({query,then:(resolve: (value:unknown)=>unknown,reject:(reason:unknown)=>unknown)=>execute(query).then(rows=>({rows})).then(resolve,reject)}));
  mocks.batch.mockImplementation((handles:{query:SQL}[])=>database.begin(async tx=>{const result=[];for(const handle of handles) result.push({rows:await execute(handle.query,tx)});return result;}));
 });
 beforeEach(async()=>{
  [org,foreign,owner,admin,member,recipient,outsider]=Array.from({length:7},()=>crypto.randomUUID());
  await database`INSERT INTO organizations(id,name) VALUES (${org},'Customer fixture'),(${foreign},'Foreign fixture')`;
  for(const id of [owner,admin,member,recipient,outsider]) await database`INSERT INTO neon_auth."user"(id,email,"emailVerified") VALUES (${id},${email(id)},true)`;
  await database`INSERT INTO organization_members(organization_id,auth_user_id,role) VALUES (${org},${owner},'owner'),(${org},${admin},'admin'),(${org},${member},'member'),(${foreign},${outsider},'owner')`;
  mocks.send.mockReset();mocks.send.mockResolvedValue({status:"sent",id:"disposable-provider"});
 });
 afterEach(async()=>{vi.unstubAllEnvs();await database`DELETE FROM organizations WHERE id IN (${org},${foreign})`;await database`DELETE FROM neon_auth."user" WHERE id IN (${owner},${admin},${member},${recipient},${outsider})`;});
 afterAll(()=>database.end());
 const token=()=>String(mocks.send.mock.calls[0]?.[0].text).match(/team-invitation#([a-f0-9]{64})/)![1];
 it("creates an expiring hashed invitation and accepts it exactly once, with UUID auth identities",async()=>{
  await inviteTeammate(owner,org,` ${email(recipient).toUpperCase()} `,"member");
  const t=token();const row=(await database`SELECT * FROM team_invitations WHERE organization_id=${org}`)[0];expect(row.token_hash).not.toBe(t);expect(row.sent_at).not.toBeNull();
  await expect(acceptTeamInvite(outsider,t)).rejects.toThrow("verified email");
  const accepted=await Promise.allSettled([acceptTeamInvite(recipient,t),acceptTeamInvite(recipient,t)]);expect(accepted.filter(r=>r.status==="fulfilled")).toHaveLength(1);
  expect((await database`SELECT role FROM organization_members WHERE organization_id=${org} AND auth_user_id=${recipient}`)[0].role).toBe("member");
  await expect(acceptTeamInvite(recipient,t)).rejects.toThrow("already been used");
 });
 it("denies foreign, ordinary-member, administrator escalation and unverified invitations",async()=>{
  for(const [actor,role] of [[outsider,"member"],[member,"viewer"],[admin,"admin"]]) await expect(inviteTeammate(actor,org,email(recipient),role)).rejects.toThrow("Only owners");
  await database`UPDATE neon_auth."user" SET "emailVerified"=false WHERE id=${recipient}`;
  await expect(inviteTeammate(owner,org,email(recipient),"member")).rejects.toThrow("existing verified");
  expect(await database`SELECT id FROM team_invitations WHERE organization_id=${org}`).toHaveLength(0);expect(mocks.send).not.toHaveBeenCalled();
 });
 it("revocation, expiry and the sender's lost permission prevent acceptance",async()=>{
  const id=await inviteTeammate(owner,org,email(recipient),"admin");const t=token();
  await expect(revokeTeamInvite(outsider,org,id)).rejects.toThrow("access changed");
  await database`UPDATE organization_members SET role='member' WHERE organization_id=${org} AND auth_user_id=${owner}`;
  await expect(acceptTeamInvite(recipient,t)).rejects.toThrow("sender");
  await database`UPDATE organization_members SET role='owner' WHERE organization_id=${org} AND auth_user_id=${owner}`;
  await revokeTeamInvite(owner,org,id);await expect(acceptTeamInvite(recipient,t)).rejects.toThrow("revoked");
  await inviteTeammate(owner,org,email(recipient),"member");const t2=String(mocks.send.mock.calls[1][0].text).match(/team-invitation#([a-f0-9]{64})/)![1];
  await database`UPDATE team_invitations SET expires_at=now()-interval '1 second' WHERE status='pending' AND organization_id=${org}`;
  await expect(acceptTeamInvite(recipient,t2)).rejects.toThrow("expired");
 });
 it("only owners can revoke or resend administrator invitations",async()=>{
  const id=await inviteTeammate(owner,org,email(recipient),"admin");const t=token();
  await expect(revokeTeamInvite(admin,org,id)).rejects.toThrow("access changed");await expect(resendTeamInvite(admin,org,id)).rejects.toThrow("Only owners");
  expect((await database`SELECT status FROM team_invitations WHERE id=${id}`)[0].status).toBe("pending");expect(await acceptTeamInvite(recipient,t)).toBe(org);
 });
 it("resends atomically and leaves the original pending on quota or validation failure",async()=>{
  const id=await inviteTeammate(owner,org,email(recipient),"member");const t=token();
  await database`UPDATE usage_counters SET used=50 WHERE organization_id=${org} AND resource=${`team-invite:${owner}`}`;
  await expect(resendTeamInvite(owner,org,id)).rejects.toThrow();expect((await database`SELECT status FROM team_invitations WHERE id=${id}`)[0].status).toBe("pending");
  await database`UPDATE usage_counters SET used=1 WHERE organization_id=${org} AND resource=${`team-invite:${owner}`}`;
  await database`UPDATE neon_auth."user" SET "emailVerified"=false WHERE id=${recipient}`;
  await expect(resendTeamInvite(owner,org,id)).rejects.toThrow("existing verified");expect((await database`SELECT status FROM team_invitations WHERE id=${id}`)[0].status).toBe("pending");
  await database`UPDATE neon_auth."user" SET "emailVerified"=true WHERE id=${recipient}`;
  const replacement=await resendTeamInvite(owner,org,id);expect(replacement).not.toBe(id);expect((await database`SELECT status FROM team_invitations WHERE id=${id}`)[0].status).toBe("revoked");
  await expect(acceptTeamInvite(recipient,t)).rejects.toThrow("revoked");const t2=String(mocks.send.mock.calls[1][0].text).match(/team-invitation#([a-f0-9]{64})/)![1];expect(await acceptTeamInvite(recipient,t2)).toBe(org);
 });
 it("does not claim delivery when the provider skips an email",async()=>{
  mocks.send.mockResolvedValue({status:"skipped"});await expect(inviteTeammate(owner,org,email(recipient),"viewer")).rejects.toThrow("delivery could not be confirmed");
  expect((await database`SELECT sent_at,status FROM team_invitations WHERE organization_id=${org}`)[0]).toMatchObject({sent_at:null,status:"pending"});
 });
 it("serializes owner removal and blocks changing one's own permissions",async()=>{
  await changeTeammate(owner,org,admin,"owner");await expect(changeTeammate(owner,org,owner,"remove")).rejects.toThrow("another owner");
  const results=await Promise.allSettled([changeTeammate(owner,org,admin,"member"),changeTeammate(admin,org,owner,"member")]);expect(results.filter(r=>r.status==="fulfilled")).toHaveLength(1);
  expect(await database`SELECT auth_user_id FROM organization_members WHERE organization_id=${org} AND role='owner'`).toHaveLength(1);
 });
 it("administrators can manage members but cannot promote owners or touch other administrators",async()=>{
  await expect(changeTeammate(admin,org,owner,"member")).rejects.toThrow("Preserve an owner");
  await expect(changeTeammate(admin,org,member,"admin")).rejects.toThrow("manage administrators");
  await changeTeammate(admin,org,member,"viewer");expect((await database`SELECT role FROM organization_members WHERE organization_id=${org} AND auth_user_id=${member}`)[0].role).toBe("viewer");
  await expect(changeTeammate(outsider,org,member,"remove")).rejects.toThrow("cannot make");
 });
 it("saves support and all three durable notifications atomically without emailing the message",async()=>{
  const id=await createSupportTicket(member,org,{subject:"Calculation issue",message:"Private customer detail goes only in the ticket",errorReference:"4137416669"});
  const notices=await database`SELECT * FROM plan_email_outbox WHERE event_id=${id}`;expect(notices).toHaveLength(3);expect(notices.map(n=>n.recipient).sort()).toEqual([email(member),"info@rauell.systems","royokola3@gmail.com"].sort());
  expect(JSON.stringify(notices)).not.toContain("Private customer detail");
  await expect(createSupportTicket(outsider,org,{subject:"Foreign issue",message:"This must not be inserted"})).rejects.toThrow("active organization");
  expect(await database`SELECT id FROM support_tickets WHERE organization_id=${org}`).toHaveLength(1);
 });
 it("rolls back tickets and outbox at the daily limit",async()=>{
  const input={subject:"Help me",message:"Need assistance with my assessment"};for(let i=0;i<5;i++) await createSupportTicket(member,org,input);
  await expect(createSupportTicket(member,org,input)).rejects.toThrow();expect(await database`SELECT id FROM support_tickets WHERE organization_id=${org}`).toHaveLength(5);expect(await database`SELECT id FROM plan_email_outbox WHERE organization_id=${org}`).toHaveLength(15);
 });
 it("RLS keeps support personal and invitations restricted to workspace managers",async()=>{
  const ticket=await createSupportTicket(member,org,{subject:"Personal issue",message:"This support message is personal"});await inviteTeammate(owner,org,email(recipient),"viewer");
  const read=async(user:string,table:string)=>database.begin(async tx=>{await tx.unsafe("SET LOCAL ROLE authenticated");await tx`SELECT set_config('test.auth_user',${user},true)`;return tx.unsafe(`SELECT id FROM ${table}`);});
  await database.unsafe('GRANT USAGE ON SCHEMA public,auth TO authenticated; GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated; GRANT EXECUTE ON FUNCTION auth.user_id() TO authenticated');
  expect(await read(member,"support_tickets")).toEqual([expect.objectContaining({id:ticket})]);expect(await read(owner,"support_tickets")).toHaveLength(0);expect(await read(outsider,"support_tickets")).toHaveLength(0);
  expect(await read(owner,"team_invitations")).toHaveLength(1);expect(await read(member,"team_invitations")).toHaveLength(0);expect(await read(outsider,"team_invitations")).toHaveLength(0);
 });
 it("restricts receipts to current verified owners or administrators in the receipt's workspace",async()=>{
  const id=crypto.randomUUID();await database`INSERT INTO manual_plan_payments(id,organization_id,payment_reference,amount_minor,currency,plan_tier,expires_at,confirmed_by) VALUES (${id},${org},${id},'500025','KES','pro',now()+interval '1 year',${owner})`;
  expect((await paymentReceiptForUser(owner,org,id))?.id).toBe(id);expect((await paymentReceiptForUser(admin,org,id))?.id).toBe(id);
  expect(await paymentReceiptForUser(member,org,id)).toBeUndefined();expect(await paymentReceiptForUser(outsider,org,id)).toBeUndefined();expect(await paymentReceiptForUser(owner,foreign,id)).toBeUndefined();
  await database`UPDATE neon_auth."user" SET "emailVerified"=false WHERE id=${owner}`;expect(await paymentReceiptForUser(owner,org,id)).toBeUndefined();
 });
 it("queues renewals once under concurrent cron calls and cancels obsolete notices",async()=>{
  await database`UPDATE organizations SET plan_tier='pro',plan_expires_at=now()+interval '6 days' WHERE id=${org}`;
  await Promise.all([queuePlanRenewals(),queuePlanRenewals()]);expect(await database`SELECT id FROM plan_email_outbox WHERE organization_id=${org} AND kind='plan-renewal'`).toHaveLength(2);
  await database`UPDATE organizations SET plan_expires_at=now()+interval '1 year' WHERE id=${org}`;
  await dispatchPlanNotifications();expect(mocks.send).not.toHaveBeenCalled();expect(await database`SELECT id FROM plan_email_outbox WHERE organization_id=${org}`).toHaveLength(0);
 });
 it("queues expiry notices and excludes permanent verified administrators",async()=>{
  vi.stubEnv("ADMIN_ENTERPRISE_USER_IDS",owner);vi.stubEnv("ADMIN_EMAILS",email(owner));
  await database`UPDATE organizations SET plan_tier='pro',plan_expires_at=now()-interval '1 day' WHERE id=${org}`;
  await queuePlanRenewals();expect((await database`SELECT recipient,kind FROM plan_email_outbox WHERE organization_id=${org}`)).toEqual([expect.objectContaining({recipient:email(admin),kind:"plan-expired"})]);
  await dispatchPlanNotifications();expect(mocks.send).toHaveBeenCalledTimes(1);expect(mocks.send.mock.calls[0][0].subject).toContain("StimaPulse");
 });
});
