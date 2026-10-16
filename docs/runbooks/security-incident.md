# Runbook: security incident or data breach

**Severity:** SEV1 until shown otherwise.

This runbook covers suspected unauthorized access to accounts or data, leaked
credentials, and any exposure of personal data. It is an operational guide, not
legal advice: involve the data protection contact and legal counsel early.

## How you notice

- A customer or researcher reports access to data they should not see.
- Unexpected administrator actions in the platform audit log.
- A secret (database URL, API key, `CRON_SECRET`, auth secret) appears somewhere
  it should not: a repository, a ticket, a screenshot, a public paste.
- Provider security notices from Vercel, Neon, Upstash, Resend or GitHub.

## First hour

1. **Open an incident log** with the time you learned of it. Under Kenya's Data
   Protection Act, 2019 the clock for notifying the Office of the Data
   Protection Commissioner (ODPC) runs from when you become aware of a breach;
   confirm the exact duties with counsel.
2. **Contain without destroying evidence:**
   - Rotate any exposed secret immediately in the provider, then update it in
     Vercel and anywhere else it is used (for `CRON_SECRET`, every
     cron-job.org job). Redeploy if needed.
   - Revoke sessions or disable the affected accounts.
   - If an application flaw is exposing data, roll back to a safe deployment or
     take the affected feature offline.
3. **Preserve evidence:** export relevant Vercel logs, the platform audit log,
   provider access logs and the incident timeline before they expire. Do not
   delete records to "clean up".

## Assess

- What data was involved (personal data, documents, financial records)?
- Whose data (which organizations and people) and how many?
- Was it viewed, copied, changed or deleted? For how long was it exposed?
- Is the exposure ongoing?

Use read-only queries on a branch where possible, not production.

## Notify

- **ODPC:** if personal data was affected, the Data Protection Act, 2019
  requires notifying the ODPC without delay, generally within 72 hours of
  becoming aware. Prepare the facts, likely consequences and measures taken.
- **Affected people:** where there is a real risk of harm, notify them in clear
  language: what happened, what data, what you have done and what they should
  do.
- **Customers' organizations:** inform affected workspace owners directly.
- **Providers:** report to the provider if their platform was involved.

Record every notification, when it was made and by whom. Use the privacy
contact, privacy@stimapulse.com, and StimaPulse-branded communications.

## Recover

- Fix the root cause on a branch, verify with `npm run verify:launch` and the
  security tests, and release through the normal process.
- If data was changed or deleted, recover it as in the
  [database runbook](./database-incident.md).
- Review access: remove unneeded accounts, confirm admin multi-factor
  sign-in, and check the scope of every key.

## Close

Write a post-incident review: timeline, impact, root cause, notifications made,
and the changes that prevent a repeat. Keep it with the incident evidence for
the retention period agreed with counsel.
