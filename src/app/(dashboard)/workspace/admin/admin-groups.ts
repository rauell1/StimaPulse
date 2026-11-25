/** Admin pages grouped by the job an administrator is doing. */
export interface AdminLink { href: string; title: string; description: string; risky?: string }
export interface AdminGroup { id: string; label: string; links: AdminLink[] }

export const ADMIN_GROUPS: AdminGroup[] = [
  {
    id: "people",
    label: "People and orgs",
    links: [
      { href: "/workspace/admin/organizations", title: "Organizations", description: "Every workspace, its access and status. Suspend or reinstate a workspace.", risky: "Suspending blocks every member" },
      { href: "/workspace/admin/directory", title: "Directory", description: "All workspaces and member counts. Viewing as a workspace is switched off." },
      { href: "/workspace/admin/invites", title: "Invitations", description: "Send private invitations and setup links to confirmed people.", risky: "Sends email" },
      { href: "/workspace/admin/audiences", title: "Legacy waitlist and subscribers", description: "Historical waitlist records and current newsletter subscribers." },
      { href: "/workspace/admin/support", title: "Support requests", description: "Read customer requests and update their status." },
    ],
  },
  {
    id: "billing",
    label: "Historical billing",
    links: [
      { href: "/workspace/admin/plan-requests", title: "Billing history", description: "Read-only legacy plan requests and payment records. New paid plans are retired." },
    ],
  },
  {
    id: "content",
    label: "Content and email",
    links: [
      { href: "/workspace/admin/newsletters", title: "Newsletters", description: "Write an email and send it to the legacy waitlist or newsletter subscribers.", risky: "Emails everyone in the audience" },
      { href: "/workspace/admin/alerts", title: "Banner for all users", description: "Show or clear a message at the top of every workspace.", risky: "Every user sees it" },
    ],
  },
  {
    id: "catalog",
    label: "Catalog",
    links: [
      { href: "/workspace/admin/catalog", title: "Equipment catalog and prices", description: "Inverters, panels, batteries and chargers used by every full assessment.", risky: "Changes every full assessment" },
      { href: "/workspace/electricity-prices", title: "Electricity prices", description: "The base prices suggested to customers." },
    ],
  },
  {
    id: "system",
    label: "System health and audit",
    links: [
      { href: "/workspace/admin/health", title: "System health", description: "Database, email, jobs, AI and price updates, checked live." },
      { href: "/workspace/admin/audit", title: "Audit log", description: "Who did what, including refused attempts." },
      { href: "/workspace/admin/analytics", title: "Analytics", description: "Workspaces, people, calculations and sign-ups." },
      { href: "/workspace/admin/usage", title: "AI usage", description: "Requests to the AI provider and their size." },
      { href: "/workspace/admin/flags", title: "Feature flags", description: "Not active yet. All available workspace features are free." },
      { href: "/workspace/privacy-compliance", title: "Privacy requests", description: "Data requests, consent records and retention (privacy administrators only)." },
    ],
  },
];
