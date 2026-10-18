# Retargeting and conversion tracking

StimaPulse can send visits and key actions on its public pages to Meta Pixel
(Facebook and Instagram ads) and Google Analytics 4. Both respect the cookie
banner: GA4 needs the visitor to accept analytics, and Meta Pixel needs them to
accept marketing.

## Turning on Meta Pixel

1. In Meta Events Manager, create a pixel (a "Web" data source) and copy its
   numeric ID.
2. In Events Manager settings for that pixel, leave **Automatic advanced
   matching** off. StimaPulse never sends form contents or email addresses, and
   the cookie policy says so.
3. Set `NEXT_PUBLIC_META_PIXEL_ID` to the ID in the Vercel project's
   environment variables (Production, and Preview if you want to test there),
   then redeploy. The value is read at build time.
4. Open the site, accept all cookies, and check the pixel in Events Manager's
   **Test events** tab or with the Meta Pixel Helper browser extension.

With the variable unset or not numeric, the pixel never loads.

## What is sent

Page views go to Meta only from public pages listed in `RETARGETING_PATHS`
(`src/features/privacy-consent/engine/meta-pixel.ts`): the home page,
solutions, guides and articles, pricing, contact, the calculator, and the
sign-in and register pages that hold the waitlist form. Workspace, account,
admin, supplier exchange and emailed links (invitations, password resets,
email confirmations) send nothing. Add a new public page to the list to include
it.

| Visitor action | Meta Pixel | GA4 |
| --- | --- | --- |
| Views a public page | `PageView` | `page_view` (automatic) |
| First edit in the solar calculator | `CalculatorUsed` (custom) | `calculator_used` |
| Sends the contact form | `Lead`, `content_name: contact` | `generate_lead`, `lead_source: contact` |
| Joins the waitlist | `Lead`, `content_name: waitlist` | `generate_lead`, `lead_source: waitlist` |
| Subscribes to the newsletter | `NewsletterSignup` (custom) | `generate_lead`, `lead_source: newsletter` |

Send new events through `trackConversion` in
`src/features/privacy-consent/engine/track-conversion.ts`, which checks consent
and the page for each provider.

## Building audiences

- **Meta:** in Ads Manager, create a Custom Audience from the pixel's website
  traffic, for example "visited /pricing in the last 30 days" or "triggered
  `CalculatorUsed`, excluding `Lead`".
- **Google Ads:** link GA4 to Google Ads and build audiences in GA4 from the
  same pages and events. The marketing choice already grants Google's
  `ad_personalization` consent signal, so no extra code is needed.

## Changing providers

Adding another advertising or analytics provider means disclosing it in the
cookie policy and privacy notice, publishing new document versions (see
`src/features/legal`), allowing its hosts in `src/lib/security/csp.ts`, and
bumping `CONSENT_POLICY_VERSION` in `src/features/privacy-consent/receipt.ts`
so visitors are asked again.
