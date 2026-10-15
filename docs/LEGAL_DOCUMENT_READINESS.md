# Legal document setup and remaining approvals

The software checks operator configuration and records an authenticated user's
explicit agreement. Neither a configured field nor a receipt verifies company
registration, ODPC status, legal enforceability or acceptance of a negotiated
customer order. The drafts in the registration pack are not published by this PR.

## Configure public operator details

The founder supplied these approved public pre-incorporation details: individual
operator Roy Okola Otieno, Vishnu Industrial Park, Ruiru, privacy@stimapulse.com.
They are the default profile when **none** of the LEGAL_* fields is set. StimaPulse
is the brand, not a claimed incorporated company. No registration number is invented.
The Ruiru correspondence address does not verify a registered office or permit;
review the checklist's Nairobi assumption against the actual Kiambu/local jurisdiction.
The public legal and privacy contact is privacy@stimapulse.com (October 2026),
which Cloudflare Email Routing forwards to the founder's monitored inboxes. It
replaced the earlier temporary contact info@rauell.systems.
Confirm permission to use the address for filings and applicable permits.
Code does not verify those facts. No email was sent to test mailbox delivery.

After incorporation or a change of operator details, set the complete override in
Vercel and redeploy. Partial or explicitly blank overrides fail closed:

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
tests cover each page body and the shared legal disclosure shell, and require each content change to be reviewed/versioned and archived; preserve
old archives rather than replacing historical text. The cookie-purpose consent
version remains separate; a legal-page header change does not opt users into analytics.

Account settings, subscription, team joining and first-run onboarding provide unchecked terms/privacy controls.
Agreement and notice acknowledgement are separate from optional marketing/analytics.
The authenticated same-origin API records the user identity, server timestamp,
operator snapshot, versions and content fingerprints in the server-only platform
audit table. It rejects missing operator details, false/forged/stale submissions,
oversized bodies and unavailable shared rate protection; database failures are not
reported as acceptance. Existing-user receipts are not backfilled or inferred from
page views. Changes to operator/versions require a fresh explicit receipt.

Email registration and private-invitation signup require a current explicit
acceptance payload before the provider is contacted or an invitation consumed.
Receipt identity comes from the successful provider response. If persistence fails
after an account is created, the response does not report completed signup or retry
creation: the user must sign in and record agreement before onboarding.

First workspace creation, V1 claiming and team-invitation acceptance require the
signed-in user's current receipt. Public email registration is at `/auth/register`
and remains controlled by `PUBLIC_REGISTRATIONS_ENABLED`; the private invitation
route remains email-bound. Missing or invalid overridden operator details block signup and new purchases.
OAuth provider account creation is controlled by the provider: these changes do not
claim to prevent creation of an identity directly at Neon. Social sign-in still
uses the existing rollout policy; application onboarding must have a current receipt.

Pro requests and renewals require current acceptance by the verified requesting
owner/admin. Paid activation independently checks the organization's authorized
owner/admin receipt inside the atomic billing statement, including the requester
when a request is supplied; approval/payment/plan changes roll back together.
Billing audit entries record the applicable manifest hash. Changed documents or
operator details require re-review before new purchases. External bank/M-Pesa
transfers cannot be prevented by this software; arrange those only after the
validated request/order. A checkbox is not a substitute for an agreed price,
refund policy or signed customer order.

Existing sign-in, request cancellation, Free downgrade and account deletion are
not conditioned on agreeing to new terms. `/account` exposes account/privacy controls
without needing an organization first. Existing use is not backfilled as acceptance.
Re-agreement after incorporation does not automatically novate old customer
contracts; obtain any necessary counterparty agreement separately.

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
2. Before signup, verify the button is disabled until both explicit acknowledgement boxes are checked. Missing operator data must block signup without consuming an invitation.
3. Sign in and open Account. Both acknowledgement boxes start unchecked.
4. Record agreement; refresh and verify the accepted timestamp persists.
5. Confirm analytics/marketing preferences are unchanged.
6. Change operator details in a disposable environment; the old receipt must no longer
   be reported as current. An old open tab must receive 409 until it reloads.
7. Remove operator configuration or interrupt persistence in a test environment;
   no successful receipt may be shown.

8. Attempt new workspace creation, team joining and a Pro request without a current
   receipt. Each must fail without a write. Confirm cancellation/Free downgrade and
   account deletion remain accessible.
9. Create a request, change the operator in a disposable environment, then attempt
   paid activation. The request remains pending and no payment is recorded until
   the customer re-reviews current terms.

Acceptance download is available at `/api/legal/acceptance/export` for the current
signed-in user, including historical latest acceptance if the current terms changed.
Exports are private/no-store, scoped by the verified session identity and clearly
labelled as copies of server records, not government certificates. When documents
change during signup or acceptance, the form refreshes its manifest, clears both
acknowledgements and requires another explicit choice; it does not automatically
accept new versions or discard signup name/email/password fields.
