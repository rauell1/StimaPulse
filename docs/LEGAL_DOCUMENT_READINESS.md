# Legal document setup and remaining approvals

The software checks operator configuration and records an authenticated user's
explicit agreement. Neither a configured field nor a receipt verifies company
registration, ODPC status, legal enforceability or acceptance of a negotiated
customer order. The drafts in the registration pack are not published by this PR.

## Configure public operator details

Set these in Vercel, then redeploy:

- `LEGAL_OPERATOR_TYPE`: `individual` before incorporation, `company` only after approval.
- `LEGAL_OPERATOR_NAME`: actual contracting person's name or approved company name.
- `LEGAL_OPERATOR_ADDRESS`: approved public business correspondence address.
- `LEGAL_CONTACT_EMAIL`: an authorized, monitored legal/privacy contact.
- `LEGAL_COMPANY_REGISTRATION_NUMBER`: required when type is company.

These appear publicly on the three legal pages. Do not use ID scans, KRA PIN
certificates, payment credentials or a private address that you do not intend to
publish. Resolve the registered-office/correspondence-address choice separately.
The admin Environment Health page warns about missing operator fields. Its OK
state means fields are configured, not that the registry or an advocate verified them.

## Version and acceptance evidence

Terms, privacy and cookie pages have their own published version and update date.
Their content source is archived under `docs/legal/published/`. Source-fingerprint
tests require each content change to be reviewed/versioned and archived; preserve
old archives rather than replacing historical text. The cookie-purpose consent
version remains separate; a legal-page header change does not opt users into analytics.

Account settings and first-run onboarding provide unchecked terms/privacy controls.
Agreement and notice acknowledgement are separate from optional marketing/analytics.
The authenticated same-origin API records the user identity, server timestamp,
operator snapshot, versions and content fingerprints in the server-only platform
audit table. It rejects missing operator details, false/forged/stale submissions,
oversized bodies and unavailable shared rate protection; database failures are not
reported as acceptance. Existing-user receipts are not backfilled or inferred from
page views. Changes to operator/versions require a fresh explicit receipt.

This is a receipt collection control, not an application-wide acceptance gate.
Account creation and unrelated APIs are not globally blocked by it. If acceptance
must precede a particular sale or access grant, implement that agreed contractual
workflow after the approved terms/order and registration details are settled.
A user agreeing again after incorporation does not automatically novate a prior
customer contract; obtain any necessary counterparty agreement separately.

## Publication and operational work still required

Approve paid-plan scope, payment/cancellation/refund rules, support commitments and
liability wording before accepting paying customers. Provide the approved company
identity, registration details and address. Review DPA/subprocessor/transfer and
retention schedules against real provider contracts and regions. Keep current NVIDIA
trial/non-confidential input restrictions until an appropriate arrangement is confirmed.
Registration/tax/ODPC/permit/trademark and employment/IP questions cannot be settled by
code. Verify the checklist's fees, thresholds and filing deadlines with the relevant
Kenyan authorities and advisers. No government approval is inferred from environment
variables. Tax/permit/renewal calendars require actual dates and verified obligations.

Acceptance receipts use the existing platform audit retention/deletion controls.
Set the justified retention/access policy with the legal review; this change does
not create indefinite retention or promise deletion of shared/customer records.
No new database migration is required (platform audit RLS from 0036 must be applied).

## Manual acceptance checks after configuration

1. Open terms/privacy/cookies and confirm the actual operator and consistent contacts.
2. Sign in and open Account. Both acknowledgement boxes start unchecked.
3. Record agreement; refresh and verify the accepted timestamp persists.
4. Confirm analytics/marketing preferences are unchanged.
5. Change operator details in a disposable environment; the old receipt must no longer
   be reported as current. An old open tab must receive 409 until it reloads.
6. Remove operator configuration or interrupt persistence in a test environment;
   no successful receipt may be shown.
