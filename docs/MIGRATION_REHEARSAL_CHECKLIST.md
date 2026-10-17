# Migration rehearsal checklist

Use this checklist to rehearse pending database migrations on an isolated Neon
branch before applying them to production. It turns the rules in
[MIGRATIONS.md](./MIGRATIONS.md), [DEPLOYMENT.md](./DEPLOYMENT.md),
[SECURITY_HARDENING.md](./SECURITY_HARDENING.md) and
[PRODUCTION_READINESS_IMPLEMENTATION.md](./PRODUCTION_READINESS_IMPLEMENTATION.md)
into one ordered run. Tick each box, paste the evidence into the record at the
end, and do not apply anything to production until every gate in section 9 is
met.

Migrations in the repository on 16 October 2026 run to
`0038_launch_private_records`. The production ledger state is not recorded in
the repository; section 2 finds out what is actually pending.

## Pending migrations to watch

> Status 2026-10-17: production (`br-noisy-surf-awwdoy3r`) already has all of
> these applied, with a clean schema check. The table is kept as the record of
> what each one changed and as a guide for rehearsing future migrations.

These are the migrations most likely to be pending and the specific risks to
check for each.

| Migration | What it does | What to check in rehearsal |
| --- | --- | --- |
| `0029_security_isolation` | Creates the `stimapulse_private` schema with `SECURITY DEFINER` membership helpers, enables row-level security on many tables, and replaces the old isolation policies | Function owner, grants, `BYPASSRLS` on the owner, that the application role cannot replace the functions, and real-identity access checks |
| `0030_production_reliability` | Adds consent receipts, erasure requests, the job outbox and usage counters and reservations, and a unique index on `tariff_profiles (organization_id, name, version)` | **Duplicate tariff rows block the unique index**; run the preflight in section 4 first |
| `0031_assessment_drafts` | Personal draft autosave tables | Draft save and recovery in the app |
| `0032_heavy_vulture` | Small schema change | Covered by `db:schema-check` |
| `0033_private_access_invitations` | Private account invitations with unique email and token indexes | Invitation create, resend and accept |
| `0034_manual_plan_upgrades` | Manual plan payment records | Plan request, recorded payment, PDF acknowledgement |
| `0035_customer_launch_workflows` | Team invitations, support tickets, outbox constraint change | Team invite, support ticket, notification cron |
| `0036` to `0038` | Further launch isolation and private records policies | Owner, viewer and foreign-tenant access checks |

## 0. Before you start

- [ ] GitHub Actions is running again (billing restored). The protected
  **Database release** workflow and CI both depend on it.
- [ ] You have Neon Console access to the production project
  (`odd-scene-22777380`, production branch `br-noisy-surf-awwdoy3r`) and the
  **migration owner** connection (direct, unpooled URL). Never use the pooled
  URL for migrations.
- [ ] A test identity exists for each role you will check: an owner, a viewer,
  a supplier invitee and a user in a different organization. Use non-production
  test accounts only.
- [ ] Work from a clean checkout of the exact `main` commit you intend to
  release: `git checkout main && git pull && git status` shows no changes.
  Record the commit hash.
- [ ] `npm ci` and `npm run doctor` succeed locally.

## 1. Code gate on the release commit

- [ ] `npm run verify:launch` passes. It runs lint, typecheck, unit tests,
  script tests, the release dependency audit and the production build, and
  writes `launch-results/code-checks.json` as evidence.
- [ ] `git status` is still clean afterwards (the report must come from an
  unmodified checkout).

## 2. Find out what is pending in production (read-only)

```bash
DATABASE_URL_UNPOOLED=<production-direct-url> npm run db:check
```

- [ ] Confirm the target host it prints is an endpoint of the production
  branch `br-noisy-surf-awwdoy3r` (Neon Console, **Branches → production →
  Computes**). A result from any other branch does not tell you about production.
- [ ] Record the list of missing migrations it prints. Exit 0 means nothing is
  pending; stop here.
- [ ] Do not run `db:migrate` against production in this step.

## 3. Create the rehearsal branch

- [ ] In the Neon Console, create a branch from the production branch
  (`br-noisy-surf-awwdoy3r`) at the
  current point in time. Name it `rehearsal-YYYYMMDD`.
- [ ] Record the branch name and the exact creation timestamp (this is also the
  point-in-time reference if production later needs restoring).
- [ ] Copy the branch's **direct** connection string for the migration owner
  role. Keep it out of the repository, chat logs and screenshots.
- [ ] Confirm the branch is not the production endpoint: the host must differ
  from production's host and from its pooled alias.

## 4. Preflight checks on the branch

Run these with `psql "<branch-direct-url>"` before migrating.

- [ ] **Duplicate tariff versions** (blocks the `0030` unique index):

  ```sql
  SELECT organization_id, name, version, count(*)
  FROM tariff_profiles
  GROUP BY 1, 2, 3
  HAVING count(*) > 1;
  ```

  Must return no rows. If it returns rows, stop and decide with the data owner
  which version to keep, then fix the data in production first through a
  reviewed change. Never delete rows on the branch only and carry on.
- [ ] **Current ledger**:

  ```sql
  SELECT count(*) AS applied, max(created_at) AS latest
  FROM drizzle.__drizzle_migrations;
  ```

  The count must match what `db:check` reported in section 2.
- [ ] **Roles**:

  ```sql
  SELECT rolname, rolsuper, rolbypassrls, rolcanlogin
  FROM pg_roles
  WHERE rolname IN (current_user, 'authenticated')
  ORDER BY rolname;
  ```

  Record which role runs migrations and whether it has `BYPASSRLS` or owns the
  tables.

## 5. Apply the migrations to the branch

```bash
DATABASE_URL_UNPOOLED=<branch-direct-url> npm run db:release
```

`db:release` runs `db:migrate`, then `db:check`, then `db:schema-check`.

- [ ] All three steps pass. Record the start and finish time and the full
  output.
- [ ] If any migration fails, record the error, stop, and fix forward with a
  new migration on a branch. Never edit an applied migration file and never
  use `drizzle-kit push`.

## 6. Verify the security setup created by 0029 onwards

- [ ] **Helper functions are owned by the migration owner and are
  `SECURITY DEFINER`**:

  ```sql
  SELECT p.proname, pg_get_userbyid(p.proowner) AS owner, p.prosecdef
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'stimapulse_private'
  ORDER BY 1;
  ```

- [ ] **Only `authenticated` can execute them, not `PUBLIC`**:

  ```sql
  SELECT p.proname,
         has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute,
         has_function_privilege('public', p.oid, 'EXECUTE') AS public_can_execute
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'stimapulse_private';
  ```

- [ ] **The application role cannot replace the functions.** It must not be
  the function owner or a member of the owner role:

  ```sql
  SELECT pg_has_role('<application_role>', '<function_owner>', 'MEMBER');
  ```

  Must be `false`.
- [ ] **Row-level security is on for every protected table**:

  ```sql
  SELECT tablename, tableowner, rowsecurity
  FROM pg_tables
  WHERE schemaname = 'public'
  ORDER BY tablename;
  ```

  Record any table with `rowsecurity = false` and confirm it is intentionally
  public or system-only.
- [ ] **Policies exist where expected**:

  ```sql
  SELECT tablename, count(*) AS policies
  FROM pg_policies
  WHERE schemaname = 'public'
  GROUP BY tablename
  ORDER BY tablename;
  ```

## 7. Run the application against the branch

- [ ] Point a Vercel **preview** deployment of the release commit at the branch
  by setting `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct) for
  that preview only. Never change the production environment variables for a
  rehearsal.
- [ ] `/api/health` on the preview reports the release commit.
- [ ] Sign in as each test identity and check, through the real Neon Auth
  identity path:
  - [ ] Owner: create a project, enter an assessment, run a calculation, open
    the report.
  - [ ] Viewer: can read the organization's projects and reports; cannot edit.
  - [ ] Foreign-organization user: cannot see or open the first
    organization's projects, reports, uploads or audit events, including by
    pasting their URLs.
  - [ ] Supplier invitee: can open only their own RFQ invitation and submit
    one quote.
  - [ ] Drafts (`0031`): edit an assessment, reload, and confirm recovery.
  - [ ] Private invitation (`0033`): create, resend and accept an invitation.
  - [ ] Plan request and manual payment record (`0034`), and download the PDF
    acknowledgement.
  - [ ] Team invitation and support ticket (`0035`), and confirm the
    notification email is queued.
- [ ] If E2E credentials for the branch are configured, run
  `npm run test:e2e` against the preview with `E2E_REQUIRE_AUTH=true`.

## 8. Rehearse the rollback window

- [ ] Deploy the **previous** production commit as a second preview against
  the same migrated branch and confirm its main pages load. Additive migrations
  should leave the old build working; if it breaks, the release cannot be
  rolled back by redeploying and needs a different plan.
- [ ] Confirm you know how to restore production to the timestamp recorded in
  section 3 with Neon point-in-time restore, and who is allowed to do it.

## 9. Go or no-go

Proceed to production only if all of these are true:

- [ ] Sections 1 to 8 passed with evidence recorded.
- [ ] No duplicate tariff rows, or the duplicates were resolved in production
  through a reviewed change and the preflight now returns nothing there too.
- [ ] Function ownership, grants and row-level security matched expectations.
- [ ] Every access check in section 7 behaved correctly, especially the
  foreign-organization denial.
- [ ] The previous build works against the migrated schema.
- [ ] A named person is available to watch the release and handle rollback.

## 10. Production release

- [ ] In GitHub, configure the `production-database` environment: required
  reviewers, deployment limited to `main`, and the secret
  `DATABASE_URL_UNPOOLED` set to the production **direct** migration owner URL.
- [ ] Note the production point-in-time timestamp immediately before release.
- [ ] Run the **Database release** workflow on `main` and approve it. It runs
  `npm run db:release` against production.
- [ ] Confirm independently:
  `DATABASE_URL_UNPOOLED=<production-direct-url> npm run db:check` exits 0.
- [ ] Deploy the application commit (normal Vercel `main` deployment, or the
  **Production redeploy** workflow) and confirm `/api/health` reports it.
- [ ] Repeat the owner and foreign-organization checks from section 7 on
  production with test accounts.
- [ ] Delete the rehearsal branch once the release is confirmed, and record its
  deletion.

## Rehearsal record

Copy this block into the release ticket or
[LAUNCH_READINESS_EVIDENCE.md](./LAUNCH_READINESS_EVIDENCE.md).

| Item | Value |
| --- | --- |
| Release commit | |
| Pending migrations (section 2) | |
| Rehearsal branch and creation time | |
| Duplicate tariff preflight result | |
| `db:release` on branch: start, finish, result | |
| Function owner and grants | |
| Tables without row-level security, and why | |
| Owner, viewer, supplier, foreign-tenant checks | |
| Previous build against migrated branch | |
| Go or no-go decision, by whom, when | |
| Production release time and `db:check` result | |
| Rehearsal branch deleted | |
