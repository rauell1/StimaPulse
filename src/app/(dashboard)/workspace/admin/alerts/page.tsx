import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { systemAlerts, platformAuditEvents } from "@/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { assertPrivileged, auditPrivilegedFailure } from "@/lib/privileged-access";
import { ConfirmSubmitButton } from "@/features/operations/confirm-submit-button";

export const dynamic = "force-dynamic";

async function saveAlertAction(formData: FormData) {
  "use server";
  const { data } = await auth.getSession();
  const session = await assertPrivileged(data, "admin.alert");
  const message = formData.get("message") as string;
  const action = formData.get("action") as string;

  if (!["clear", "publish"].includes(action) || (action === "publish" && (typeof message !== "string" || !message.trim() || message.length > 500))) throw new Error("Invalid banner input");
  const database = db();
  const clear = database.update(systemAlerts).set({ isActive: false }).where(eq(systemAlerts.isActive, true));
  const audit = database.insert(platformAuditEvents).values({ authUserId: session.user.id, action: `admin.alert.${action}` });
  await auditPrivilegedFailure(session, `admin.alert.${action}`, async () => {
    if (action === "clear") await database.batch([clear, audit]);
    else await database.batch([clear, database.insert(systemAlerts).values({ message: message.trim(), isActive: true }), audit]);
  });
  revalidatePath("/", "layout");
}

export default async function AlertsPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (!session.user.emailVerified || !isSuperAdmin(session.user.email)) redirect("/workspace");

  let current = "";
  try {
    const activeAlert = await db().select().from(systemAlerts).where(eq(systemAlerts.isActive, true)).limit(1);
    current = activeAlert[0]?.message || "";
  } catch {
    // Table may not exist yet - page still renders usably
  }

  return (
    <div style={{ maxWidth: 600, display: "flex", flexDirection: "column", gap: "2rem" }}>
      <header>
        <h1 style={{ margin: "0 0 0.5rem", fontSize: "1.5rem", color: "var(--fg)" }}>Banner for all users</h1>
        <p style={{ margin: 0, color: "var(--muted)" }}>Write a short message (for example planned maintenance). Publishing shows it at the top of every workspace for every user until you remove it. Publishing and removing are recorded in the audit log.</p>
      </header>

      <div style={{ background: "var(--surface)", border: "1px solid var(--line)", padding: "2rem", borderRadius: "var(--radius-lg, 12px)" }}>
        <form action={saveAlertAction} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <label htmlFor="banner-message" style={{ fontWeight: 500, color: "var(--fg)" }}>Message</label>
          <input 
            type="text" 
            id="banner-message"
            maxLength={500}
            name="message" 
            defaultValue={current} 
            placeholder="e.g. Scheduled maintenance in 2 hours"
            style={{ width: "100%", padding: "0.75rem", border: "1px solid var(--line)", borderRadius: "4px", background: "var(--surface)", color: "var(--fg)" }}
          />
          <div style={{ display: "flex", gap: "1rem", marginTop: "1rem" }}>
            <ConfirmSubmitButton name="action" value="publish" className="primary-button" confirmMessage="Show this banner at the top of every workspace, for every signed-in user, now?">Publish banner</ConfirmSubmitButton>
            <ConfirmSubmitButton name="action" value="clear" className="danger-button" confirmMessage="Remove the banner for everyone now?" style={{ background: "var(--danger-surface)", color: "var(--danger)", border: "none", borderRadius: "4px", padding: "0 1rem", fontWeight: 700 }}>Remove banner</ConfirmSubmitButton>
          </div>
        </form>
      </div>

      {current && (
        <div style={{ padding: "1rem", background: "var(--warning-surface)", color: "var(--warning)", borderRadius: "4px", border: "1px solid var(--warning)" }}>
          <strong>Showing now:</strong> {current}
        </div>
      )}
    </div>
  );
}
