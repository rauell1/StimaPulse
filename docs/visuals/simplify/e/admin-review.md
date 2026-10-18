# Admin section review (17 Oct 2026)

Walked on https://stimapulse.com with the platform admin account, desktop
1440x900, Pixel 7 and 320px, read-only (every non-GET request was blocked in
the browser). Before screenshots: `before/desktop/` and `before/pixel7/`.

Scores: 1 (poor) to 5 (excellent). "Risky actions" lists each action that
sends, deletes, changes plans or blocks access, and whether it has a
confirmation (C), a plain warning about what happens (W) and an audit log
entry (A), before and after this change.

All 15 pages returned 200 with no console errors on all three devices. All
redirect signed-out visitors to sign-in; every page and action also checks
platform admin access on the server. Signed-in non-admin checks could not be
run because the Free test account returned 401; `admin/access.test.ts`
covers ordinary users for the actions.

| Page | One purpose | Primary action | Clarity before / after | Empty, loading, error states | Risky actions (before, after) | 320px tables | Keyboard focus |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Admin hub | Find the right admin task | Open a task | 3 / 4 (grouped by task, risky ones labelled, false "browse as tenant" removed) | Stats fall back to 0 if a query fails | None on the page | Cards stack | Cards had no focus ring; fixed |
| Organizations | Plans and workspace status | Manage | 3 / 4 | Shows counts; no empty state needed | Save plan: W, A before; C, W, A after. Suspend / reinstate: A before; C, W, A after | Table scrolls | OK |
| Directory | List every workspace | None (impersonation off) | 2 / 4 (said "Click Login As User", which does not exist) | Shows "Impersonation unavailable" per row | Impersonation: disabled and audited | OK | No focusable rows |
| Invitations | Invite people and send setup links | Notify confirmed users | 4 / 4 | "3 entries total" | Notify all, send invitation, send or resend link, revoke: A before; C, W, A after | Table scrolls | OK |
| Waitlist and subscribers | See who signed up | None (read only) | 3 / 4 | Counts in headings | None | OK | No focusable items |
| Support requests | Answer customers | Save status | 4 / 4 | "No support requests yet." | Status change: A | OK | OK |
| Plan requests and payments | Confirm payment, switch plan | Confirm payment and activate | 4 / 4 | "No outstanding plan emails." | Record payment: checkbox, W, A before; plus C after. Decline: A before; C, W, A after | Table scrolls | OK |
| Newsletters | Email an audience | Send newsletter | 3 / 4 | Error if nobody to send to | Send: A only before; C (names the audience, "cannot be undone"), W, A after | Form only | OK |
| Banner for all users | Show or clear a site banner | Publish banner | 3 / 4 | Shows what is live now | Publish and clear: A only before; C, W, A after | Form only | OK |
| Catalog | Edit equipment and prices | + Add | 3 / 3 | Counts per tab | Delete, reset, import, bulk price change: C, A | 6 tabs and buttons ran off the right edge; now wrap | OK |
| System health | Is everything working | Refresh (page) | 3 / 3 | Each check falls back to "unavailable" | Retry job: checkbox, A | Cards stack | No focusable cards |
| Audit log | Who did what | Filter | 2 / 2 | "Showing up to 100..." | None | Table scrolls | Filter input had no focus ring; fixed |
| Analytics | Growth at a glance | None | 3 / 3 | Zeros | None | OK | No focusable items |
| AI usage | Provider requests and size | None | 3 / 3 | "Not reported" | None | Table scrolls | No focusable items |
| Feature flags | Placeholder | None | 2 / 3 ("Not active yet" in the menu) | Says toggles are not implemented | None | OK | OK |

## Fixed in this change

- Admin navigation grouped by task on every admin page and on the hub:
  People and orgs; Plans and billing; Content and email; Catalog; System
  health and audit. The riskiest actions are labelled ("Careful: emails
  everyone in the audience", "Suspending blocks every member").
- Plain confirmations that say what will happen before: publish or remove
  the banner, send a newsletter (names the audience), notify all confirmed
  users, send or revoke an invitation, change a plan, record a payment,
  decline a request, suspend or reinstate a workspace. Server checks and
  audit entries are unchanged.
- Plain headings: Organizations, Directory, Waitlist and subscribers, AI
  usage, System health, Analytics, Newsletters, Banner for all users.
- The Directory no longer tells admins to "Click Login As User"; it says
  viewing as a workspace is switched off.
- The impersonation banner reads "Administrator view: you are looking at
  <org> as that workspace" with "Exit and return to your workspace". Starting
  impersonation stays disabled and audited.
- Catalog tabs and toolbar wrap on phones instead of running off the edge.
- Visible focus rings on admin links and inputs.
- Electricity price tracker status moved from the customer page to System
  health (PR A).

## Proposals, ranked

1. **Newsletter preview and recipient count.** Show "This goes to N people"
   and offer "Send a test to me" before Send. Needs a read query and a
   test-send action.
2. **Readable audit log.** Show names instead of user IDs, plain action
   names ("Plan changed") instead of codes, and filters for organization,
   action and date.
3. **Scoped, read-only "view as workspace".** Today impersonation is off.
   If it is built, keep the banner with one-click exit, time-limit it and
   audit every page view.
4. **Re-sign-in button.** Where admin changes need a sign-in within 30
   minutes, offer a "Sign in again" button rather than a sentence.
5. **Organizations on phones.** Use one card per workspace below 700px
   instead of a wide table.
6. **Hide Feature flags** from the menu until toggles exist.
7. **Cron status endpoint.** `/api/cron/scan-kplc-tariffs/status` is
   readable without signing in (by design, for cron-job.org checks).
   Consider a token if the status details become sensitive.
