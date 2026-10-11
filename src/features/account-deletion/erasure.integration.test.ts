import { e2eMigrationUrl } from "../../../scripts/e2e-database";
import { describe, expect, it, vi } from "vitest";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "@/db/schema";
vi.mock("@/db", () => ({ db: () => { throw new Error("Provide the isolated database explicitly"); } }));
import { deleteAccount } from "./service";

const url = process.env.TEST_DATABASE_URL
  ? e2eMigrationUrl(process.env.TEST_DATABASE_URL, process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL)
  : undefined;
const userId = process.env.TEST_ERASURE_USER_ID;
const email = process.env.TEST_ERASURE_EMAIL;
describe.skipIf(!url || !userId || !email)("disposable account erasure", () => {
  it("removes app and provider data for an explicitly selected disposable identity", async () => {
    if (!email?.startsWith("stimapulse-qa-") || !userId || !url) throw new Error("Disposable identity required");
    if (process.env.DATABASE_URL && new URL(url).hostname.replace("-pooler.", ".") === new URL(process.env.DATABASE_URL).hostname.replace("-pooler.", ".")) throw new Error("Production target refused");
    const client = neon(url);
    const [identity] = await client`select email from neon_auth."user" where id=${userId}`;
    if (identity?.email !== email) throw new Error("Disposable identity does not match");
    const memberships = await client`select o.id,o.name from organizations o join organization_members m on m.organization_id=o.id where m.auth_user_id=${userId}`;
    expect(memberships.length).toBeGreaterThan(0);
    if (memberships.some(row => !String(row.name).startsWith("StimaPulse Disposable QA"))) throw new Error("Non-test workspace refused");
    const targets = memberships.map(row => row.id);
    await deleteAccount({ authUserId: userId, email }, drizzle(client, { schema }));
    const [counts] = await client`select
      (select count(*)::int from organizations where id=any(${targets}::uuid[])) as organizations,
      (select count(*)::int from sites where organization_id=any(${targets}::uuid[])) as sites,
      (select count(*)::int from organization_members where auth_user_id=${userId}) as members,
      (select count(*)::int from neon_auth."user" where id=${userId}) as users,
      (select count(*)::int from neon_auth.account where "userId"=${userId}) as accounts,
      (select count(*)::int from neon_auth.session where "userId"=${userId}) as sessions,
      (select count(*)::int from neon_auth.verification where identifier like ${`%${email}%`}) as verification_records`;
    expect(Object.values(counts)).toEqual(Array(7).fill(0));
  }, 60000);
});
