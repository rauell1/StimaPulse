"use client";

import { useState, useMemo } from "react";
import type { AccessOverview } from "@/features/access-invitations/service";
import { NotificationForm, RevokeForm } from "./notification-form";
import { LocalTime } from "@/components/local-time";

export function InvitesTable({ entries }: { entries: AccessOverview[] }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "ready" | "invited" | "uninvited">("all");

  const filtered = useMemo(() => {
    return entries.filter((entry) => {
      const matchesSearch = !search || entry.email.toLowerCase().includes(search.toLowerCase().trim());
      if (!matchesSearch) return false;

      if (filter === "ready") return entry.hasOrganization;
      if (filter === "invited") return Boolean(entry.notifiedAt) && !entry.hasOrganization;
      if (filter === "uninvited") return !entry.notifiedAt && !entry.hasOrganization;
      return true;
    });
  }, [entries, search, filter]);

  const counts = useMemo(() => ({
    all: entries.length,
    ready: entries.filter((e) => e.hasOrganization).length,
    invited: entries.filter((e) => e.notifiedAt && !e.hasOrganization).length,
    uninvited: entries.filter((e) => !e.notifiedAt && !e.hasOrganization).length,
  }), [entries]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      {/* Search and Filter Controls */}
      <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ flex: "1 1 240px", maxWidth: "360px" }}>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by customer email…"
            style={{
              width: "100%",
              padding: "0.5rem 0.75rem",
              borderRadius: "8px",
              border: "1px solid var(--line)",
              background: "var(--surface)",
              color: "var(--fg)",
              fontSize: "0.875rem",
            }}
          />
        </div>

        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          {[
            { id: "all", label: `All (${counts.all})` },
            { id: "ready", label: `Ready (${counts.ready})` },
            { id: "invited", label: `Invited (${counts.invited})` },
            { id: "uninvited", label: `Uninvited (${counts.uninvited})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as typeof filter)}
              style={{
                padding: "4px 12px",
                borderRadius: "999px",
                fontSize: "0.8rem",
                fontWeight: 600,
                border: "1px solid var(--line)",
                cursor: "pointer",
                background: filter === tab.id ? "var(--moss, #275D4A)" : "var(--surface)",
                color: filter === tab.id ? "#ffffff" : "var(--muted)",
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table Container */}
      {filtered.length === 0 ? (
        <p style={{ color: "var(--muted)", padding: "1.5rem 0", margin: 0 }}>
          No entries match your search or filter.
        </p>
      ) : (
        <div
          style={{
            border: "1px solid var(--line)",
            borderRadius: "var(--radius-lg, 12px)",
            overflowX: "auto",
            background: "var(--surface)",
          }}
        >
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--line)", background: "var(--surface-muted)" }}>
                {["Email", "Access Status", "Last Notification", "Actions"].map((col) => (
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
              {filtered.map((entry, idx) => {
                const isConfirmed = entry.status === "confirmed" || entry.status === "direct";
                const accessStatus = entry.hasOrganization
                  ? "Ready"
                  : entry.hasAccount
                  ? "Account created"
                  : entry.revokedAt
                  ? "Revoked"
                  : entry.usedAt
                  ? "Link used - resend"
                  : entry.notifiedAt && entry.expired
                  ? "Expired"
                  : entry.notifiedAt
                  ? "Invited"
                  : entry.deliveryPending
                  ? "Pending delivery"
                  : entry.status === "pending"
                  ? "Awaiting confirmation"
                  : "Not invited";

                return (
                  <tr
                    key={entry.email}
                    style={{
                      borderBottom: idx < filtered.length - 1 ? "1px solid var(--line)" : "none",
                    }}
                  >
                    <td style={{ padding: "0.75rem 1rem", color: "var(--fg)", fontWeight: 500 }}>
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
                          background: entry.hasOrganization
                            ? "rgba(39,93,74,0.18)"
                            : isConfirmed
                            ? "rgba(39,93,74,0.10)"
                            : "var(--surface-muted)",
                          color: entry.hasOrganization || isConfirmed ? "var(--moss, #275D4A)" : "var(--muted)",
                          border: `1px solid ${entry.hasOrganization || isConfirmed ? "var(--moss, #275D4A)" : "var(--line)"}`,
                        }}
                      >
                        {accessStatus}
                      </span>
                    </td>
                    <td style={{ padding: "0.75rem 1rem", color: "var(--muted)" }}>
                      {entry.notifiedAt ? (
                        <span className="admin-nowrap">
                          <LocalTime date={entry.notifiedAt} />
                        </span>
                      ) : (
                        "Not sent"
                      )}
                    </td>
                    <td style={{ padding: "0.75rem 1rem" }}>
                      <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                        {entry.hasOrganization ? (
                          <span style={{ color: "var(--moss)", fontWeight: 600 }}>Active Workspace</span>
                        ) : isConfirmed ? (
                          <NotificationForm email={entry.email} sent={Boolean(entry.notifiedAt) || entry.deliveryPending} />
                        ) : (
                          <span className="field-hint">Awaiting email confirmation</span>
                        )}
                        {!entry.hasAccount && !entry.usedAt && !entry.revokedAt && entry.notifiedAt && (
                          <RevokeForm email={entry.email} />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.8rem" }}>
        Showing {filtered.length} of {entries.length} total entries · {counts.ready} active workspaces · {counts.invited} awaiting setup
      </p>
    </div>
  );
}
