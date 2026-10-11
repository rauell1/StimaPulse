import { sql } from "drizzle-orm";
import { db } from "../src/db";
import { notifyConfirmedUsers, recipientFor } from "../src/features/access-invitations/service";
import { publicAppOrigin } from "../src/lib/config/public-origin";

async function main() {
  if (process.argv.includes("--send")) {
    // Do not email signup links before the invitation page is deployed.
    const page = await fetch(`${publicAppOrigin()}/auth/invite`, { redirect: "error" });
    if (!page.ok || !(await page.text()).includes("Welcome to StimaPulse")) {
      throw new Error("Deploy the private invitation flow before sending notifications.");
    }
    const result = await notifyConfirmedUsers();
    console.log(JSON.stringify(result));
    if (result.failed) process.exitCode = 1;
    return;
  }
  const rows = await db().execute(sql`SELECT email FROM waitlist_entries WHERE status='confirmed' ORDER BY confirmed_at,id`);
  const counts = { confirmed: rows.rows.length, accountInvitations: 0, organizationReminders: 0, alreadySetUpOrBlocked: 0 };
  for (const row of rows.rows) {
    const target = await recipientFor(String(row.email));
    if (target.has_organization || target.blocked) counts.alreadySetUpOrBlocked++;
    else if (target.account_id) counts.organizationReminders++;
    else counts.accountInvitations++;
  }
  console.log("Preview only. No emails sent.");
  console.log(JSON.stringify(counts));
}
main().catch(() => { console.error("Access notification operation failed. Check database, Auth branch, migration and email settings. No successful send is implied."); process.exitCode = 1; });
