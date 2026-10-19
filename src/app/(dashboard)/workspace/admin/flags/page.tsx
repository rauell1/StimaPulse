import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { AdminPill } from "../admin-ui";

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
        <p className="admin-lede">
          Planned features. You cannot switch them on or off here yet.
        </p>
      </header>

      {/* Info box */}
      <div className="admin-callout">
        To change what an organization can use, set its plan on the{" "}
        <Link href="/workspace/admin/organizations">
          Organizations
        </Link>{" "}
        page.
      </div>

      {/* Table */}
      <div className="admin-table-scroll admin-table-card is-scroll">
        <table className="admin-table">
          <thead>
            <tr>
              {["Flag Key", "Label", "Description", "Status"].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {EXAMPLE_FLAGS.map((flag) => (
              <tr key={flag.key}>
                <td className="is-muted is-mono">
                  {flag.key}
                </td>
                <td className="is-strong">
                  {flag.label}
                </td>
                <td className="is-muted">
                  {flag.description}
                </td>
                <td>
                  <AdminPill>
                    Coming soon
                  </AdminPill>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Footer note */}
      <p className="admin-footnote">
        Runtime feature flags are unavailable. Access remains governed by implemented plan and authorization policies; billing and impersonation are disabled.
      </p>
    </div>
  );
}
