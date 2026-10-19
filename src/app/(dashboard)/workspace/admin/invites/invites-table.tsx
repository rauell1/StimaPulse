"use client";

import { useState, useMemo } from "react";
import type { AccessOverview } from "@/features/access-invitations/service";
import { NotificationForm, RevokeForm } from "./notification-form";
import { LocalTime } from "@/components/local-time";
import { AdminPill } from "../admin-ui";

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
    <div className="admin-stack-sm">
      {/* Search and Filter Controls */}
      <div className="admin-toolbar">
        <div className="admin-search-field">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by customer email…"
            aria-label="Filter by customer email"
          />
        </div>

        <div className="admin-chips">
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
              className="admin-chip"
              aria-pressed={filter === tab.id}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table Container */}
      {filtered.length === 0 ? (
        <p className="admin-empty is-padded">
          No entries match your search or filter.
        </p>
      ) : (
        <div className="admin-table-card is-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                {["Email", "Access Status", "Last Notification", "Actions"].map((col) => (
                  <th key={col}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((entry) => {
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
                  <tr key={entry.email}>
                    <td className="is-strong">
                      {entry.email}
                    </td>
                    <td>
                      <AdminPill tones={entry.hasOrganization ? ["moss", "strong"] : isConfirmed ? ["moss"] : []}>
                        {accessStatus}
                      </AdminPill>
                    </td>
                    <td className="is-muted">
                      {entry.notifiedAt ? (
                        <span className="admin-nowrap">
                          <LocalTime date={entry.notifiedAt} />
                        </span>
                      ) : (
                        "Not sent"
                      )}
                    </td>
                    <td>
                      <div className="admin-row-actions">
                        {entry.hasOrganization ? (
                          <span className="admin-ok-text">Active Workspace</span>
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

      <p className="admin-footnote">
        Showing {filtered.length} of {entries.length} total entries · {counts.ready} active workspaces · {counts.invited} awaiting setup
      </p>
    </div>
  );
}
