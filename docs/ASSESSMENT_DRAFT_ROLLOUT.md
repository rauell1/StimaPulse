# Assessment draft protection

The assessment editor saves a personal working copy after one second without changes. It restores the inputs, project, name and current step when the same user returns to the same editor in the same organization. New assessments have one working copy per starting project; existing assessments have one per assessment. The final Save action still creates an immutable assessment version and preview result.

## Release order

1. Check out the release branch containing `0031_assessment_drafts`.
2. Apply and verify it on the intended isolated staging database first:

   ```powershell
   node --env-file=.env.local node_modules/drizzle-kit/bin.cjs migrate
   node --env-file=.env.local --import tsx scripts/check-migrations.ts
   node --env-file=.env.local --import tsx scripts/check-schema-drift.ts
   ```

3. Expect **32 migrations** through `0031_assessment_drafts`, and **49 application tables** with a clean structural check. Confirm the reported target is the intended database.
4. Deploy the candidate to staging, then complete the authenticated checks below. Apply and verify the same migration on production before deploying this application version there. A Git branch such as `test,ci` does not identify a staging database or deployment.

The migration is additive. An application rollback can retain the table and unfinished drafts. Do not drop the table or rewrite the migration ledger to roll back the UI.

## User acceptance

- Change an electricity input, advance to the final step, and enter a name. Wait for **Saved**, reload, and confirm all entries and the current step return.
- Return to an existing assessment and verify that its project stays fixed. Draft edits must not alter a previously saved version or report.
- Fail the draft API request using browser developer tools, edit an input, and verify a retry message appears. Attempt a link navigation and cancel the warning. Restore access, select **Retry saving**, and verify **Saved** before reloading.
- Open the same editor in two tabs. Save a change in one, then edit in the other. The second must offer **Reload latest draft** rather than replace the newer saved work. Confirm replacement and review the latest values.
- Save the finished assessment while a draft request is delayed. Confirm that older requests cannot restore the finished draft. A failed final save must preserve the working copy.
- Submit an empty required field in the project cost form. Confirm the message appears beside that field, receives keyboard focus, and clears after correction. Check currency-specific amount errors too.
- Run an assessment and verify its active results page updates automatically. Simulate a failed run and use its retry control; the page must not claim success prematurely.
- Repeat the main journey on a narrow phone viewport and with keyboard navigation. Ask representative first-time users to finish an assessment without coaching; record confusing wording or steps.

## Privacy and failure behavior

- The server derives user and organization from the session and membership. Request bodies cannot select another owner. Target projects and assessments are checked against the organization.
- Personal working copies are server-only, have RLS enabled without end-user SQL policies, and use private/no-store API responses. They are not stored in browser local storage.
- Writes have same-origin checks, rate limiting, bounded validated payloads and revision checks. A stale revision is a conflict, never an unconditional overwrite. The SQL text cast preserves JSON objects across PostgreSQL drivers.
- Final publication records a finished marker in the same transaction as the assessment. Its revision fences requests already in flight. Account erasure deletes personal drafts, including those in shared organizations; scheduled reconciliation removes entries inactive for 90 days.
- Reload, link and external-form warnings protect changes still awaiting acknowledgement. Browser history traversal is guarded where the Navigation API supports cancellation. Browser-controlled prompts and navigation support vary; **Saved** is the confirmation that the server has retained the working copy. Do not treat a failed or pending save as durable.

## Verification boundary

Automated verification covers payload validation, API origin/auth/target checks, bounded bodies, acknowledgements, conflicts, canonical JSON comparison, actual PostgreSQL concurrent writers, transaction rollback and end-user SQL denial. CI runs the draft PostgreSQL tests against its disposable service database.

Local isolated browser checks exercise the actual editor and forms with an in-memory revision API on desktop and mobile. These checks validate client behavior separately from the real API and database tests; they do not prove staging authentication or provider availability. Live staging acceptance, first-time user sessions, monitoring alerts and restoration drills require the deployed environment and operational owners.

Candidate verification on 2026-10-06: lint, TypeScript and production build passed; Vitest reported 899 passed and 35 environment-gated skips. The disposable PostgreSQL run passed 21 supplier, job and draft integration tests. The local ledger contains all 32 exact migration hashes and its 49-table schema matches snapshot `0031`. Desktop (1280px) and mobile (390px) isolated browser verification passed 40 checks, including link, form and browser-back cancellation with a failed save. The build used inert CI configuration, and no production database was changed during these checks.
