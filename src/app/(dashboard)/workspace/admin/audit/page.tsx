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
    <div className="admin-page">
      <header>
        <h1>Audit Log</h1>
        <p className="admin-lede">
          Showing up to 100 organization events and 200 platform events, newest first.
        </p>
      </header>

      {/* Search form */}
      <form method="get" className="admin-filter">
        <input
          name="q"
          defaultValue={q ?? ""}
          placeholder="Filter by action code, for example scenario.delete"
          aria-label="Filter by action code"
        />
        <button type="submit" className="primary-button">
          Filter
        </button>
        {q && (
          <a href="/workspace/admin/audit" className="admin-quiet-link">
            Clear
          </a>
        )}
      </form>

      {fetchError && (
        <div className="admin-status-box" role="alert">
          {fetchError}
        </div>
      )}

      {!fetchError && events.length === 0 && (
        <p className="admin-empty">
          {q ? `No events matching "${q}".` : "No audit events found."}
        </p>
      )}

      {events.length > 0 && (
        <div className="admin-table-scroll admin-table-card is-scroll">
          <table className="admin-table is-compact">
            <thead>
              <tr>
                {["Time", "Organization", "Action", "Subject", "User"].map((col) => (
                  <th key={col}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id}>
                  {/* Time */}
                  <td className="is-muted is-nowrap">
                    <LocalTime date={event.createdAt} />
                  </td>

                  {/* Organization */}
                  <td>
                    {event.orgName ?? (
                      <span className="is-italic">{event.platformEvent && !event.organizationReferenced ? "Platform" : "Organization unavailable"}</span>
                    )}
                  </td>

                  {/* Action */}
                  <td>
                    <span title={event.action} className="is-strong">{plainCode(event.action)}</span>
                  </td>

                  {/* Subject */}
                  <td>
                    <span title={event.subjectType}>{plainCode(event.subjectType)}</span>
                    {event.subjectId && (
                      <span className="is-sub">
                        · {event.subjectId.slice(0, 8)}…
                      </span>
                    )}
                  </td>

                  {/* User ID - truncated */}
                  <td className="is-muted is-mono">
                    {event.authUserId.slice(0, 12)}…
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="admin-footnote">
        Showing {events.length} of {allEvents.length} fetched event{allEvents.length !== 1 ? "s" : ""}
        {q ? ` · filtered by "${q}"` : ""}
      </p>
    </div>
  );
}
