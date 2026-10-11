import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeAll, afterAll, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ execute: vi.fn(), send: vi.fn() }));
vi.mock("@/db", () => ({ db: () => ({ execute: mocks.execute }) }));
vi.mock("@/lib/email/client", () => ({ sendEmail: mocks.send }));
vi.mock("@/lib/config/env", () => ({ serverEnv: () => ({ RESEND_API_KEY: "test", EMAIL_FROM: "test@example.com" }) }));
import { notifyRecipient, consumeInvitation, notifyConfirmedUsers, revokeInvitation, listAccessRecipients } from "./service";
const url = process.env.ACCESS_INVITES_TEST_DATABASE_URL;
const local = Boolean(url && /@(127\.0\.0\.1|localhost)(:\d+)?\//.test(url));
if (url && !local) throw new Error("Invitation integration tests require an isolated localhost database.");
const suite = local ? describe : describe.skip;
suite("private invitations against isolated PostgreSQL", () => {
  const client = local ? postgres(url!, { max: 4 }) : null;
  const dialect = new PgDialect();
  beforeAll(async () => {
    if (!client) return;
    // This is an explicitly isolated test database, never a production schema.
    await client.unsafe(`CREATE SCHEMA neon_auth;
      CREATE TABLE neon_auth."user" (id uuid PRIMARY KEY, email text NOT NULL);
      CREATE TABLE organizations (id text PRIMARY KEY, deleted_at timestamptz);
      CREATE TABLE organization_members (organization_id text, auth_user_id text);
      CREATE TABLE erasure_requests (auth_user_id text);
      CREATE TABLE waitlist_entries (id serial, email text, status text, confirmed_at timestamptz DEFAULT now(),created_at timestamptz DEFAULT now());`);
    await client.unsafe((await readFile("drizzle/0033_private_access_invitations.sql", "utf8")).replaceAll("--> statement-breakpoint", ""));
    mocks.execute.mockImplementation(async statement => {
      const query = dialect.sqlToQuery(statement);
      return { rows: await client.unsafe(query.sql, query.params as never[]) };
    });
  });
  beforeEach(async () => {
    if (!client) return;
    mocks.send.mockReset().mockResolvedValue({ status: "sent", id: "test-delivery" });
    await client.unsafe(`TRUNCATE access_invitations,waitlist_entries,organization_members,organizations,erasure_requests,neon_auth."user";
      INSERT INTO neon_auth."user" VALUES ('00000000-0000-4000-8000-000000000001','existing@example.com'),('00000000-0000-4000-8000-000000000002','ready@example.com'),('00000000-0000-4000-8000-000000000003','blocked@example.com');
      INSERT INTO organizations VALUES ('organization',NULL);
      INSERT INTO organization_members VALUES ('organization','00000000-0000-4000-8000-000000000002');
      INSERT INTO erasure_requests VALUES ('00000000-0000-4000-8000-000000000003');
      INSERT INTO waitlist_entries(email,status) VALUES ('new@example.com','confirmed'),('existing@example.com','confirmed'),('ready@example.com','confirmed'),('blocked@example.com','confirmed'),('pending@example.com','pending');`);
  });
  afterAll(async () => { await client?.end(); });
  it("notifies only eligible confirmed users, chooses the right message, and skips repeated bulk sends", async () => {
    expect(await notifyConfirmedUsers()).toEqual({ sent: 2, skipped: 2, failed: 0 });
    expect(mocks.send.mock.calls.map(([message]) => message.to)).toEqual(["new@example.com", "existing@example.com"]);
    expect(mocks.send.mock.calls[0][0].text).toContain("/auth/invite#");
    expect(mocks.send.mock.calls[1][0].text).toContain("do not need a second account");
    expect(await notifyConfirmedUsers()).toEqual({ sent: 0, skipped: 4, failed: 0 });
    expect(mocks.send).toHaveBeenCalledTimes(2);
  });
  it("enforces email binding, expiry and atomic single-use token redemption", async () => {
    await notifyRecipient("new@example.com");
    const token = mocks.send.mock.calls[0][0].text.match(/\/auth\/invite#([a-f0-9]{64})/)[1];
    expect(await consumeInvitation(token, "someone-else@example.com")).toBe(false);
    await client!`UPDATE access_invitations SET expires_at=now()-interval '1 second'`;
    expect(await consumeInvitation(token, "new@example.com")).toBe(false);
    await client!`UPDATE access_invitations SET expires_at=now()+interval '1 day'`;
    expect((await Promise.all([consumeInvitation(token, "new@example.com"), consumeInvitation(token, "new@example.com")])).sort()).toEqual([false, true]);
    const [stored] = await client!`SELECT token_hash,used_at FROM access_invitations`;
    expect(stored.token_hash).not.toBe(token);
    expect(stored.used_at).toBeTruthy();
  });
  it("deduplicates concurrent notifications and invalidates an old link after an explicit resend", async () => {
    expect((await Promise.all([notifyRecipient("new@example.com"), notifyRecipient("new@example.com")])).sort()).toEqual(["sent", "skipped"]);
    const oldToken = mocks.send.mock.calls[0][0].text.match(/\/auth\/invite#([a-f0-9]{64})/)[1];
    await client!`UPDATE access_invitations SET updated_at=now()-interval '6 minutes'`;
    expect(await notifyRecipient("new@example.com", true)).toBe("sent");
    const newToken = mocks.send.mock.calls[1][0].text.match(/\/auth\/invite#([a-f0-9]{64})/)[1];
    expect(await consumeInvitation(oldToken, "new@example.com")).toBe(false);
    expect(await consumeInvitation(newToken, "new@example.com")).toBe(true);
  });

  it("revokes a private link and shows direct invites plus real account state", async () => {
    await notifyRecipient("direct@example.com");
    const token = mocks.send.mock.calls[0][0].text.match(/\/auth\/invite#([a-f0-9]{64})/)[1];
    expect(await revokeInvitation("direct@example.com")).toBe(true);
    expect(await consumeInvitation(token, "direct@example.com")).toBe(false);
    const rows = await listAccessRecipients();
    expect(rows.find(row => row.email === "direct@example.com")).toMatchObject({ status: "direct", hasAccount: false });
    expect(rows.find(row => row.email === "direct@example.com")?.revokedAt).toBeTruthy();
    expect(rows.find(row => row.email === "existing@example.com")).toMatchObject({ hasAccount: true, hasOrganization: false });
    expect(rows.find(row => row.email === "ready@example.com")).toMatchObject({ hasAccount: true, hasOrganization: true });
  });

  it("allows exactly one winner when revocation races account creation", async () => {
    await notifyRecipient("new@example.com");
    const token = mocks.send.mock.calls[0][0].text.match(/\/auth\/invite#([a-f0-9]{64})/)[1];
    expect((await Promise.all([consumeInvitation(token, "new@example.com"), revokeInvitation("new@example.com")])).sort()).toEqual([false, true]);
    expect(await consumeInvitation(token, "new@example.com")).toBe(false);
  });

  it("keeps a delivered invitation usable and avoids bulk duplication if receipt persistence fails", async () => {
    const execute = mocks.execute.getMockImplementation()!;
    mocks.execute.mockImplementation(async statement => {
      if (dialect.sqlToQuery(statement).sql.includes("SET sent_at=now()")) throw new Error("receipt write failed");
      return execute(statement);
    });
    await expect(notifyRecipient("direct@example.com")).rejects.toThrow("email was sent");
    mocks.execute.mockImplementation(execute);
    expect(await notifyRecipient("direct@example.com")).toBe("skipped");
    expect(mocks.send).toHaveBeenCalledTimes(1);
    const token = mocks.send.mock.calls[0][0].text.match(/\/auth\/invite#([a-f0-9]{64})/)[1];
    expect(await consumeInvitation(token, "direct@example.com")).toBe(true);
  });

  it("keeps token records hidden and nonredeemable to a direct database reader", async () => {
    await notifyRecipient("new@example.com");
    await client!.unsafe(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='invitation_test_reader') THEN CREATE ROLE invitation_test_reader NOLOGIN; END IF; END $$;
      GRANT SELECT,UPDATE ON access_invitations TO invitation_test_reader;`);
    await client!.begin(async reader => {
      await reader.unsafe("SET LOCAL ROLE invitation_test_reader");
      expect(await reader.unsafe("SELECT * FROM access_invitations")).toHaveLength(0);
      expect(await reader.unsafe("UPDATE access_invitations SET used_at=now() RETURNING id")).toHaveLength(0);
    });
  });
  it("invalidates an undelivered link and allows a later delivery retry", async () => {
    mocks.send.mockRejectedValueOnce(new Error("provider unavailable"));
    await expect(notifyRecipient("new@example.com")).rejects.toThrow("not delivered");
    const [stored] = await client!`SELECT token_hash,sent_at FROM access_invitations`;
    expect(stored).toMatchObject({ token_hash: null, sent_at: null });
    expect(await notifyRecipient("new@example.com")).toBe("sent");
  });
});
