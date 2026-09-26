import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { systemAlerts } from "@/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export const dynamic = "force-dynamic";

async function saveAlertAction(formData: FormData) {
  "use server";
  const { data: session } = await auth.getSession();
  if (!session?.user || !isSuperAdmin(session.user.email)) return;
  
  const message = formData.get("message") as string;
  const action = formData.get("action") as string;

  try {
    if (action === "clear") {
      await db().update(systemAlerts).set({ isActive: false }).where(eq(systemAlerts.isActive, true));
    } else if (action === "publish" && message) {
      await db().update(systemAlerts).set({ isActive: false }).where(eq(systemAlerts.isActive, true));
      await db().insert(systemAlerts).values({ message, isActive: true });
    }
    revalidatePath("/", "layout");
  } catch (err) {
    console.error("saveAlertAction failed:", err);
  }
}

export default async function AlertsPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (!isSuperAdmin(session.user.email)) redirect("/workspace");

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
        <h1 style={{ margin: "0 0 0.5rem", fontSize: "1.5rem", color: "var(--fg)" }}>System Alerts</h1>
        <p style={{ margin: 0, color: "var(--muted)" }}>Publish a banner that will appear across all workspaces.</p>
      </header>

      <div style={{ background: "var(--surface)", border: "1px solid var(--line)", padding: "2rem", borderRadius: "var(--radius-lg, 12px)" }}>
        <form action={saveAlertAction} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <label style={{ fontWeight: 500, color: "var(--fg)" }}>Banner Message</label>
          <input 
            type="text" 
            name="message" 
            defaultValue={current} 
            placeholder="e.g. Scheduled maintenance in 2 hours"
            style={{ width: "100%", padding: "0.75rem", border: "1px solid var(--line)", borderRadius: "4px", background: "var(--surface)", color: "var(--fg)" }}
          />
          <div style={{ display: "flex", gap: "1rem", marginTop: "1rem" }}>
            <button type="submit" name="action" value="publish" className="primary-button">Publish Alert</button>
            <button type="submit" name="action" value="clear" className="danger-button" style={{ background: "var(--danger-surface)", color: "var(--danger)", border: "none", borderRadius: "4px", padding: "0 1rem", fontWeight: 700 }}>Clear Active Alert</button>
          </div>
        </form>
      </div>

      {current && (
        <div style={{ padding: "1rem", background: "var(--warning-surface)", color: "var(--warning)", borderRadius: "4px", border: "1px solid var(--warning)" }}>
          <strong>Currently Active:</strong> {current}
        </div>
      )}
    </div>
  );
}
