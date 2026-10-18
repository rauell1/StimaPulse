import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { auditEvents, organizations, platformAuditEvents, jobOutbox } from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";
import { LocalTime } from "@/components/local-time";

export const dynamic = "force-dynamic";

type AuditRow = {
  id: string;
  action: string;
  subjectType: string;
  subjectId: string | null;
  authUserId: string;
  metadata: unknown;
  createdAt: Date;
  orgName: string | null;
  platformEvent?: boolean;
  organizationReferenced?: boolean;
};

/** Display-only label for stored codes such as "admin.organization.plan.denied" or "calculation_run". */
function plainCode(code: string) {
  const words = code.replace(/[._-]+/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { data: session } = await auth.getSession();
  if (!session?.user?.emailVerified || !isSuperAdmin(session?.user?.email)) {
    redirect("/workspace");
  }

  const { q } = await searchParams;

  let allEvents: AuditRow[] = [];
  let fetchError: string | null = null;

  try {
    allEvents = await db()
      .select({
        id: auditEvents.id,
        action: auditEvents.action,
        subjectType: auditEvents.subjectType,
        subjectId: auditEvents.subjectId,
        authUserId: auditEvents.authUserId,
        metadata: auditEvents.metadata,
        createdAt: auditEvents.createdAt,
        orgName: organizations.name,
      })
      .from(auditEvents)
      .leftJoin(organizations, eq(auditEvents.organizationId, organizations.id))
      .orderBy(desc(auditEvents.createdAt))
      .limit(100);
    const platform = await db().select({
      id: platformAuditEvents.id,
      action: platformAuditEvents.action,
      authUserId: platformAuditEvents.authUserId,
      metadata: platformAuditEvents.metadata,
      createdAt: platformAuditEvents.createdAt,
      orgName: organizations.name,
      jobId: jobOutbox.id,
      organizationReferenced: sql<boolean>`(${platformAuditEvents.metadata}->>'organizationId' IS NOT NULL OR ${platformAuditEvents.metadata}->>'jobId' IS NOT NULL)`,
    }).from(platformAuditEvents)
      // Compare text rather than casting historical metadata to UUID: malformed
      // or missing metadata must not prevent the entire audit log from loading.
      .leftJoin(jobOutbox, sql`${jobOutbox.id}::text = ${platformAuditEvents.metadata}->>'jobId'`)
      .leftJoin(organizations, sql`${organizations.id}::text = COALESCE(${platformAuditEvents.metadata}->>'organizationId', ${jobOutbox.organizationId}::text)`)
      .orderBy(desc(platformAuditEvents.createdAt)).limit(200);
    allEvents.push(...platform.map(event => ({ ...event, subjectType: event.jobId ? "background_job" : "platform", subjectId: event.jobId, platformEvent: true })));
    allEvents.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  } catch (err) {
    console.error("[admin/audit] Failed to fetch audit events:", err);
    fetchError = "Could not load audit events. Please try again.";
  }

  const events = allEvents.filter((e) => !q || e.action.includes(q));

  return (
    <div style={{ padding: "2rem", maxWidth: 1100, margin: "0 auto" }}>
      <h1 style={{ fontSize: "1.5rem", fontWeight: 700, marginBottom: "0.5rem", color: "var(--fg)" }}>
        Audit Log
      </h1>
      <p style={{ color: "var(--muted)", marginBottom: "1.25rem", fontSize: "0.9rem" }}>
        Showing up to 100 organization events and 200 platform events, newest first.
      </p>

      {/* Search form */}
      <form
        method="get"
        style={{
          display: "flex",
          gap: "0.5rem",
          marginBottom: "1.5rem",
          alignItems: "center",
        }}
      >
        <input
          name="q"
          defaultValue={q ?? ""}
          placeholder="Filter by action code, for example scenario.delete"
          style={{
            padding: "8px 12px",
            borderRadius: 8,
            border: "1px solid var(--line)",
            background: "var(--surface)",
            color: "var(--fg)",
            fontSize: "0.875rem",
            width: "min(320px, 100%)",
            outline: "none",
          }}
        />
        <button
          type="submit"
          className="primary-button"
          style={{ padding: "8px 16px", borderRadius: 8, fontSize: "0.875rem" }}
        >
          Filter
        </button>
        {q && (
          <a
            href="/workspace/admin/audit"
            style={{ fontSize: "0.8rem", color: "var(--muted)", textDecoration: "underline" }}
          >
            Clear
          </a>
        )}
      </form>

      {fetchError && (
        <div
          style={{
            background: "var(--surface)",
            border: "1px solid var(--warning)",
            borderRadius: "var(--radius-lg, 12px)",
            padding: "1rem",
            marginBottom: "1.5rem",
            color: "var(--warning)",
          }}
        >
          {fetchError}
        </div>
      )}

      {!fetchError && events.length === 0 && (
        <p style={{ color: "var(--muted)" }}>
          {q ? `No events matching "${q}".` : "No audit events found."}
        </p>
      )}

      {events.length > 0 && (
        <div className="admin-table-scroll"
          style={{
            border: "1px solid var(--line)",
            borderRadius: "var(--radius-lg, 12px)",
            overflowX: "auto",
            background: "var(--surface)",
          }}
        >
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8125rem" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--line)", background: "var(--surface-muted)" }}>
                {["Time", "Organization", "Action", "Subject", "User"].map((col) => (
                  <th
                    key={col}
                    style={{
                      padding: "0.75rem 1rem",
                      textAlign: "left",
                      fontWeight: 600,
                      color: "var(--muted)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {events.map((event, idx) => (
                <tr
                  key={event.id}
                  style={{
                    borderBottom: idx < events.length - 1 ? "1px solid var(--line)" : "none",
                  }}
                >
                  {/* Time */}
                  <td
                    style={{
                      padding: "0.65rem 1rem",
                      color: "var(--muted)",
                      whiteSpace: "nowrap",
                      fontSize: "0.8rem",
                    }}
                  >
                    <LocalTime date={event.createdAt} />
                  </td>

                  {/* Organization */}
                  <td style={{ padding: "0.65rem 1rem", color: "var(--fg)" }}>
                    {event.orgName ?? (
                      <span style={{ color: "var(--muted)", fontStyle: "italic" }}>{event.platformEvent && !event.organizationReferenced ? "Platform" : "Organization unavailable"}</span>
                    )}
                  </td>

                  {/* Action - pill badge */}
                  <td style={{ padding: "0.65rem 1rem" }}>
                    <span title={event.action} style={{ fontWeight: 600 }}>{plainCode(event.action)}</span>
                  </td>

                  {/* Subject */}
                  <td style={{ padding: "0.65rem 1rem", color: "var(--fg)" }}>
                    <span title={event.subjectType}>{plainCode(event.subjectType)}</span>
                    {event.subjectId && (
                      <span style={{ color: "var(--muted)", fontSize: "0.75rem", marginLeft: 4 }}>
                        · {event.subjectId.slice(0, 8)}…
                      </span>
                    )}
                  </td>

                  {/* User ID - truncated */}
                  <td
                    style={{
                      padding: "0.65rem 1rem",
                      color: "var(--muted)",
                      fontFamily: "monospace",
                      fontSize: "0.75rem",
                    }}
                  >
                    {event.authUserId.slice(0, 12)}…
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p style={{ marginTop: "0.75rem", color: "var(--muted)", fontSize: "0.8rem" }}>
        Showing {events.length} of {allEvents.length} fetched event{allEvents.length !== 1 ? "s" : ""}
        {q ? ` · filtered by "${q}"` : ""}
      </p>
    </div>
  );
}
