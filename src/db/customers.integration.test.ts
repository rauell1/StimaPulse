import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";

const url = process.env.LOCAL_POSTGRES_URL;
const local = Boolean(url && /@(127\.0\.0\.1|localhost)(:\d+)?\//.test(url));

describe.skipIf(!local)("customers under a real non-bypass tenant role", () => {
  const p = postgres(local ? url! : "postgresql://unused:unused@localhost/unused", { max: 4 });
  const orgs = [crypto.randomUUID(), crypto.randomUUID()];
  const owner = `customer-owner-${crypto.randomUUID()}`;
  const viewer = `customer-viewer-${crypto.randomUUID()}`;
  const customers = orgs.map(() => crypto.randomUUID());
  const sites = orgs.map(() => crypto.randomUUID());

  beforeAll(async () => {
    await p.unsafe("GRANT USAGE ON SCHEMA public, auth TO authenticated; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated");
    for (let i = 0; i < 2; i++) {
      await p`INSERT INTO organizations(id,name) VALUES(${orgs[i]},'Customer fixture')`;
      await p`INSERT INTO customers(id,organization_id,name) VALUES(${customers[i]},${orgs[i]},'Acme Dairies')`;
      await p`INSERT INTO sites(id,organization_id,customer_id,name,country_code,timezone) VALUES(${sites[i]},${orgs[i]},${customers[i]},'Milking parlour','KE','Africa/Nairobi')`;
    }
    await p`INSERT INTO organization_members(organization_id,auth_user_id,role) VALUES(${orgs[0]},${owner},'owner'),(${orgs[0]},${viewer},'viewer')`;
  });
  afterAll(async () => {
    await p`DELETE FROM organizations WHERE id=ANY(${orgs}::uuid[])`;
    await p.end();
  });

  const as = (id: string, run: (tx: postgres.TransactionSql) => Promise<void>) =>
    p.begin(async (tx) => {
      await tx.unsafe("SET LOCAL ROLE authenticated");
      await tx`SELECT set_config('test.auth_user',${id},true)`;
      await run(tx);
    });

  it("members read only their own organization's customers", async () => {
    for (const identity of [owner, viewer]) {
      await as(identity, async (tx) => {
        expect(await tx`SELECT id FROM customers WHERE id=ANY(${customers}::uuid[])`).toEqual([{ id: customers[0] }]);
      });
    }
    await as(`outsider-${owner}`, async (tx) => {
      expect(await tx`SELECT id FROM customers WHERE id=ANY(${customers}::uuid[])`).toHaveLength(0);
    });
  });

  it("viewers cannot add or edit customers", async () => {
    await as(viewer, async (tx) => {
      expect(await tx`UPDATE customers SET name='Renamed' WHERE id=${customers[0]} RETURNING id`).toHaveLength(0);
    });
    await expect(as(viewer, async (tx) => {
      await tx`INSERT INTO customers(organization_id,name) VALUES(${orgs[0]},'Viewer customer')`;
    })).rejects.toThrow(/row-level security/);
  });

  it("names are unique per organization regardless of case, and free again once removed", async () => {
    await expect(p`INSERT INTO customers(organization_id,name) VALUES(${orgs[0]},'ACME DAIRIES')`).rejects.toThrow(/customers_org_name_unique/);
    const removed = crypto.randomUUID();
    await p`INSERT INTO customers(id,organization_id,name,deleted_at) VALUES(${removed},${orgs[0]},'Gone Ltd',now())`;
    await p`INSERT INTO customers(organization_id,name) VALUES(${orgs[0]},'gone ltd')`;
  });

  it("removing a customer row keeps its projects, unassigned", async () => {
    await p`DELETE FROM customers WHERE id=${customers[1]}`;
    expect(await p`SELECT customer_id FROM sites WHERE id=${sites[1]}`).toEqual([{ customer_id: null }]);
  });
});
