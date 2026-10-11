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
    <div style={{ padding: "2rem", maxWidth: 900, margin: "0 auto" }}>
      {/* Header */}
      <div style={{ marginBottom: "2rem" }}>
        <h1 style={{ fontSize: "1.5rem", fontWeight: 700, color: "var(--fg)", marginBottom: "0.5rem" }}>
          Feature Flags
        </h1>
        <p style={{ color: "var(--muted)", fontSize: "0.95rem" }}>
          Feature flag examples. Runtime toggles are not implemented.
        </p>
      </div>

      {/* Info box */}
      <div
        style={{
          background: "var(--surface-muted)",
          border: "1px solid var(--line)",
          borderLeft: "4px solid var(--moss)",
          borderRadius: "var(--radius-lg, 12px)",
          padding: "1rem 1.25rem",
          marginBottom: "2rem",
          fontSize: "0.875rem",
          color: "var(--fg)",
        }}
      >
        <strong>ℹ️ Note:</strong> For now, use the{" "}
        <a
          href="/workspace/admin/organizations"
          style={{ color: "var(--moss)", textDecoration: "underline" }}
        >
          Organization Management
        </a>{" "}
        page to manually set plan tiers which implicitly controls feature access.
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
                    fontSize: "0.825rem",
                    color: "var(--fg)",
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
                    Coming Soon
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
          marginTop: "1.25rem",
          fontSize: "0.8rem",
          color: "var(--muted)",
          fontStyle: "italic",
        }}
      >
        Runtime feature flags are unavailable. Access remains governed by implemented plan and authorization policies; billing and impersonation are disabled.
      </p>
    </div>
  );
}
