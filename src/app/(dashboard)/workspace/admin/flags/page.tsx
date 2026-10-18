import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

const EXAMPLE_FLAGS = [
  {
    key: "ev_charging_module",
    label: "EV Charging Module",
    description: "EV Charging Assessment tool",
  },
  {
    key: "advanced_analytics",
    label: "Advanced Analytics",
    description: "Advanced reporting and exports",
  },
  {
    key: "multi_region",
    label: "Multi-Region Support",
    description: "Multi-region project support",
  },
] as const;

export default async function FeatureFlagsPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user || !session.user.emailVerified || !isSuperAdmin(session.user.email)) {
    redirect("/workspace");
  }

  return (
    <div className="admin-page">
      {/* Header */}
      <header>
        <h1>Feature flags</h1>
        <p style={{ color: "var(--muted)", fontSize: "0.95rem" }}>
          Planned features. You cannot switch them on or off here yet.
        </p>
      </header>

      {/* Info box */}
      <div
        style={{
          background: "var(--surface-muted)",
          border: "1px solid var(--line)",
          borderLeft: "4px solid var(--moss)",
          borderRadius: "var(--radius-lg, 12px)",
          padding: "1rem 1.25rem",
          fontSize: "0.875rem",
          color: "var(--fg)",
        }}
      >
        To change what an organization can use, set its plan on the{" "}
        <Link href="/workspace/admin/organizations" style={{ color: "var(--moss)", textDecoration: "underline" }}>
          Organizations
        </Link>{" "}
        page.
      </div>

      {/* Table */}
      <div className="admin-table-scroll"
        style={{
          background: "var(--surface)",
          border: "1px solid var(--line)",
          borderRadius: "var(--radius-lg, 12px)",
          overflowX: "auto",
        }}
      >
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "var(--surface-muted)", borderBottom: "1px solid var(--line)" }}>
              {["Flag Key", "Label", "Description", "Status"].map((h) => (
                <th
                  key={h}
                  style={{
                    padding: "0.75rem 1rem",
                    textAlign: "left",
                    fontSize: "0.75rem",
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: "var(--muted)",
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {EXAMPLE_FLAGS.map((flag, i) => (
              <tr
                key={flag.key}
                style={{
                  borderBottom: i < EXAMPLE_FLAGS.length - 1 ? "1px solid var(--line)" : "none",
                }}
              >
                <td
                  style={{
                    padding: "0.875rem 1rem",
                    fontFamily: "monospace",
                    fontSize: "0.75rem",
                    color: "var(--muted)",
                  }}
                >
                  {flag.key}
                </td>
                <td style={{ padding: "0.875rem 1rem", fontSize: "0.9rem", fontWeight: 500, color: "var(--fg)" }}>
                  {flag.label}
                </td>
                <td style={{ padding: "0.875rem 1rem", fontSize: "0.875rem", color: "var(--muted)" }}>
                  {flag.description}
                </td>
                <td style={{ padding: "0.875rem 1rem" }}>
                  <span
                    style={{
                      display: "inline-block",
                      padding: "0.2rem 0.6rem",
                      borderRadius: 999,
                      fontSize: "0.75rem",
                      fontWeight: 600,
                      background: "var(--surface-muted)",
                      color: "var(--muted)",
                      border: "1px solid var(--line)",
                    }}
                  >
                    Coming soon
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Footer note */}
      <p
        style={{
          margin: 0,
          fontSize: "0.8rem",
          color: "var(--muted)",
        }}
      >
        Runtime feature flags are unavailable. Access remains governed by implemented plan and authorization policies; billing and impersonation are disabled.
      </p>
    </div>
  );
}
