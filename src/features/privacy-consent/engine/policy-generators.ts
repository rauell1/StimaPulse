import { CookieItem, PolicyConfig } from "../types/consent";
import { PRIVACY_CONTACT_EMAIL } from "@/lib/constants/app";

export const DEFAULT_POLICY_CONFIG: PolicyConfig = {
  companyName: "StimaPulse V2",
  websiteDomain: "energymonitoringdashboard.vercel.app",
  contactEmail: PRIVACY_CONTACT_EMAIL,
  dpoEmail: PRIVACY_CONTACT_EMAIL,
  address: "Nairobi, Kenya / Global Operations",
  effectiveDate: "2026-07-21",
  jurisdiction: "Republic of Kenya / EU GDPR / California CCPA",
  analyticsProvider: "Vercel Analytics & Custom Engine",
  databaseProvider: "Neon PostgreSQL",
  authProvider: "Neon Auth",
  hostingProvider: "Vercel Cloud Infrastructure",
  dataRetentionMonths: 24,
};

export class PolicyGeneratorEngine {
  public generatePrivacyPolicy(config: PolicyConfig = DEFAULT_POLICY_CONFIG): string {
    return `# Privacy Policy for ${config.companyName}

**Effective Date:** ${config.effectiveDate}  
**Data Controller:** ${config.companyName}  
**Contact:** [${config.contactEmail}](mailto:${config.contactEmail})  
**Data Protection Officer:** [${config.dpoEmail}](mailto:${config.dpoEmail})

---

## 1. Introduction & Core Scope
${config.companyName} ("we", "us", or "our") respects your privacy and is committed to protecting your personal data in full compliance with the European Union General Data Protection Regulation (GDPR), the California Consumer Privacy Act / California Privacy Rights Act (CCPA/CPRA), and applicable regional data protection laws.

This Privacy Policy describes how we collect, process, store, and safeguard your information when you visit [${config.websiteDomain}](https://${config.websiteDomain}) or interact with our services.

---

## 2. Personal Data We Collect
We process data necessary to provide our microgrid planning, EV infrastructure analysis, and account management services:
- **Account & Identity Information:** Full name, email address, password hashes, and organization role details (managed via ${config.authProvider}).
- **Service & Calculation Data:** Site assumptions, solar irradiance queries, scenario parameters, and simulation run records stored in ${config.databaseProvider}.
- **Technical & Security Log Data:** Anonymized IP addresses, browser headers, session identifiers, audit trails, and security logs.
- **Consent Records:** Geotargeted consent selections, timestamped preference choices, Google Consent Mode v2 flags, and IAB TCF 2.3 strings.

---

## 3. Lawful Basis for Processing (GDPR Article 6)
- **Performance of Contract:** Processing account details, microgrid scenarios, and calculation runs necessary to deliver our services.
- **Legitimate Interests:** Security event logging, audit trails, fraud prevention, and system health telemetry.
- **Explicit Consent:** Optional performance analytics and marketing tracking (which can be granted or revoked at any time via our Consent Preference Center).

---

## 4. California Privacy Rights (CCPA / CPRA Disclosures)
- **No Sale or Sharing of Personal Data:** We do NOT sell or share your personal data to third parties for monetary or cross-context behavioral advertising.
- **Right to Opt-Out & Limit Use:** You have the right to request that we do not sell/share your data and limit the use of sensitive personal information.
- **Non-Discrimination:** We will never discriminate against you for exercising your privacy rights under CCPA.

---

## 5. Third-Party Sub-processors & International Transfers
Your data may be processed by the following verified cloud infrastructure providers operating under strict contractual safeguards (SCCs / Data Processing Agreements):
- **Database & Authentication:** ${config.databaseProvider} & ${config.authProvider}
- **Hosting & Edge Delivery:** ${config.hostingProvider}
- **Optional Analytics:** ${config.analyticsProvider} (processed only with active user consent)

---

## 6. Retention & Data Security
Personal data is retained for up to ${config.dataRetentionMonths} months after account closure or until a valid erasure request is submitted. We employ end-to-end TLS encryption, database access controls, HttpOnly/SameSite cookies, and automated vulnerability scanning.

---

## 7. Your Data Subject Rights
Depending on your location, you hold the right to:
1. **Access** and receive a copy of your personal data.
2. **Rectify** inaccurate or incomplete details.
3. **Erase** ("Right to be Forgotten") your account and calculation data.
4. **Restrict or Object** to certain processing operations.
5. **Data Portability** (exporting your scenario data in machine-readable JSON format).
6. **Withdraw Consent** instantly via the Cookie Settings badge on our website.

To submit a privacy request, contact our Data Protection Team at [${config.contactEmail}](mailto:${config.contactEmail}).
`;
  }

  public generateCookiePolicy(cookies: CookieItem[], config: PolicyConfig = DEFAULT_POLICY_CONFIG): string {
    const tableHeader = `| Cookie / Item | Type | Category | Provider | Duration | Description |\n|---|---|---|---|---|---|`;
    const rows = cookies.map((c) => 
      `| \`${c.name}\` | ${c.type} | **${c.category}** | ${c.provider} | ${c.duration} | ${c.description} |`
    ).join("\n");

    return `# Cookie Statement & Tracker Disclosure

**Effective Date:** ${config.effectiveDate}  
**Domain:** [${config.websiteDomain}](https://${config.websiteDomain})

---

## What Are Cookies?
Cookies and local browser storage (localStorage, sessionStorage) are small files placed on your device to store user state, secure sessions, and collect optional analytics.

---

## Active Cookie & Tracker Inventory
Below is the live, automated inventory of cookies and storage items active on ${config.companyName}:

${tableHeader}
${rows.length > 0 ? rows : "| `StimaPulse-consent` | cookie | **necessary** | StimaPulse | 1 year | Stores user privacy preference choices |"}

---

## Managing Your Cookie Preferences
You can update your consent choices at any time by clicking the **Cookie Preferences** badge located at the bottom corner of your screen. 
- **Opt-in Regions (EU/GDPR):** Non-essential cookies and analytics scripts are automatically blocked until you click "Accept All" or enable specific categories.
- **Opt-out Regions (California/CCPA):** You can toggle "Do Not Sell or Share My Personal Info" at any time.
`;
  }

  public generateTermsOfService(config: PolicyConfig = DEFAULT_POLICY_CONFIG): string {
    return `# Terms of Service for ${config.companyName}

**Effective Date:** ${config.effectiveDate}  
**Governing Law & Jurisdiction:** ${config.jurisdiction}

---

## 1. Acceptance of Terms
By accessing or using ${config.companyName} ([${config.websiteDomain}](https://${config.websiteDomain})), you agree to be bound by these Terms of Service. If you do not agree, you must cease using the application immediately.

## 2. Permitted Use & Account Responsibilities
- You are responsible for maintaining the security of your account credentials.
- The platform is designed for solar engineering, battery storage sizing, microgrid planning, and EV charging assessment.
- You agree not to reverse engineer, disrupt, or perform unauthorized scanning of our infrastructure.

## 3. Engineering Calculations & Non-Authoritative Previews
- Browser-based calculation previews are provided for rapid estimation and are non-authoritative.
- Formal server calculation runs are executed deterministically; users remain responsible for validating site-specific engineering and electrical safety standards.

## 4. Limitation of Liability
To the maximum extent permitted by applicable law, ${config.companyName} shall not be liable for indirect, incidental, or consequential damages resulting from project investment decisions or data errors.

## 5. Modifications & Contact
We reserve the right to update these terms. Questions regarding these Terms may be directed to [${config.contactEmail}](mailto:${config.contactEmail}).
`;
  }
}
