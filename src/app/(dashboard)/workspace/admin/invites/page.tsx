import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { waitlistEntries } from "@/db/schema";
import { desc } from "drizzle-orm";
import { sendInviteAction } from "./actions";
import { LocalTime } from "@/components/local-time";
import { serverEnv } from "@/lib/config/env";
import { INVITES_UNAVAILABLE_MESSAGE } from "./messages";

export const dynamic = "force-dynamic";

export default async function InvitesPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user?.emailVerified || !isSuperAdmin(session?.user?.email)) {
    redirect("/workspace");
  }

  const invitesAvailable = serverEnv().PUBLIC_REGISTRATIONS_ENABLED;
  let entries: (typeof waitlistEntries.$inferSelect)[] = [];
  let fetchError: string | null = null;

  try {
    entries = await db()
      .select()
      .from(waitlistEntries)
      .orderBy(desc(waitlistEntries.confirmedAt));
  } catch (err) {
    console.error("[admin/invites] Failed to fetch waitlist entries:", err);
    fetchError = "Could not load waitlist entries. Please try again.";
  }

  return (
    <div style={{ padding: "2rem", maxWidth: 900, margin: "0 auto" }}>
      <h1 style={{ fontSize: "1.5rem", fontWeight: 700, marginBottom: "0.5rem", color: "var(--fg)" }}>
        Waitlist - Send Invites
      </h1>
      <p style={{ color: "var(--muted)", marginBottom: "1.5rem", fontSize: "0.9rem" }}>
        Confirmed entries have verified their email. Send them a signup invite to create their StimaPulse account.
      </p>

      {!invitesAvailable && (
        <p role="status" style={{ border: "1px solid var(--warning)", borderRadius: 12, padding: "1rem", marginBottom: "1.5rem", color: "var(--fg)" }}>
          {INVITES_UNAVAILABLE_MESSAGE}
        </p>
      )}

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

      {!fetchError && entries.length === 0 && (
        <p style={{ color: "var(--muted)" }}>No waitlist entries found.</p>
      )}

      {entries.length > 0 && (
        <div
          style={{
            border: "1px solid var(--line)",
            borderRadius: "var(--radius-lg, 12px)",
            overflow: "hidden",
            background: "var(--surface)",
          }}
        >
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--line)", background: "var(--surface-muted)" }}>
                {["Email", "Status", "Joined", "Confirmed", "Actions"].map((col) => (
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
              {entries.map((entry, idx) => {
                const isConfirmed = entry.status === "confirmed";
                return (
                  <tr
                    key={entry.id}
                    style={{
                      borderBottom: idx < entries.length - 1 ? "1px solid var(--line)" : "none",
                    }}
                  >
                    <td style={{ padding: "0.75rem 1rem", color: "var(--fg)" }}>
                      {entry.email}
                    </td>
                    <td style={{ padding: "0.75rem 1rem" }}>
                      <span
                        style={{
                          display: "inline-block",
                          padding: "2px 10px",
                          borderRadius: 999,
                          fontSize: "0.75rem",
                          fontWeight: 600,
                          background: isConfirmed ? "rgba(45,106,79,0.12)" : "var(--surface-muted)",
                          color: isConfirmed ? "var(--moss)" : "var(--muted)",
                          border: `1px solid ${isConfirmed ? "var(--moss)" : "var(--line)"}`,
                        }}
                      >
                        {entry.status}
                      </span>
                    </td>
                    <td style={{ padding: "0.75rem 1rem", color: "var(--muted)" }}>
                      {entry.createdAt ? <LocalTime date={entry.createdAt} showTime={false} /> : "-"}
                    </td>
                    <td style={{ padding: "0.75rem 1rem", color: "var(--muted)" }}>
                      {entry.confirmedAt ? <LocalTime date={entry.confirmedAt} showTime={false} /> : "-"}
                    </td>
                    <td style={{ padding: "0.75rem 1rem" }}>
                      <form
                        action={async () => {
                          "use server";
                          await sendInviteAction(entry.email);
                        }}
                      >
                        <button
                          type="submit"
                          disabled={!isConfirmed || !invitesAvailable}
                          style={{
                            padding: "6px 14px",
                            borderRadius: 6,
                            border: "none",
                            cursor: isConfirmed && invitesAvailable ? "pointer" : "not-allowed",
                            fontWeight: 600,
                            fontSize: "0.8rem",
                            background: isConfirmed ? "var(--moss)" : "var(--surface-muted)",
                            color: isConfirmed ? "#fff" : "var(--muted)",
                            opacity: isConfirmed ? 1 : 0.6,
                            transition: "opacity 0.15s",
                          }}
                          title={
                            !invitesAvailable
                              ? "Unavailable while public registration is closed"
                              : isConfirmed
                              ? `Send invite to ${entry.email}`
                              : "Email not confirmed yet - cannot invite"
                          }
                        >
                          Send Invite
                        </button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p style={{ marginTop: "1rem", color: "var(--muted)", fontSize: "0.8rem" }}>
        {entries.length} entr{entries.length === 1 ? "y" : "ies"} total ·{" "}
        {entries.filter((e) => e.status === "confirmed").length} confirmed
      </p>
    </div>
  );
}
