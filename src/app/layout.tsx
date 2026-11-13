import { publicAppOrigin } from "@/lib/config/public-origin";
import type { Metadata, Viewport } from "next";
import { Gelasio, Inter, Source_Sans_3 } from "next/font/google";
import { connection } from "next/server";
import { ConsentAnalytics } from "@/features/privacy-consent/components/ConsentAnalytics";
import { AdvancedPrivacyConsent } from "@/features/privacy-consent/components/AdvancedPrivacyConsent";
import { PwaRegister } from "@/features/pwa/pwa-register";
import "./globals.css";

// Self-hosted brand fonts. Inter matches the OG and share images. Headings keep
// Georgia where it is installed; Gelasio is metric-compatible with Georgia and
// only downloads on devices without it (Android, Linux), so it is not preloaded.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const gelasio = Gelasio({ subsets: ["latin"], variable: "--font-gelasio", display: "swap", preload: false, weight: ["400", "500", "600", "700"], style: ["normal", "italic"] });
// The calm public theme's single typeface. Source Sans 3 is a humanist sans
// drawn for long reading on screens: open shapes, generous spacing and plain
// numerals, so text and money figures are easy on the eyes. Not preloaded,
// because only pages that opt in to the calm theme use it.
const sourceSans = Source_Sans_3({ subsets: ["latin"], variable: "--font-calm", display: "swap", preload: false });

export const viewport: Viewport = {
  themeColor: "#13241F",
  // Pages follow the device light or dark setting; see docs/DESIGN_TOKENS.md.
  colorScheme: "light dark",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

const metadataBaseUrl = publicAppOrigin();

export const metadata: Metadata = {
  metadataBase: new URL(metadataBaseUrl),
  title: {
    default: "StimaPulse | Energy decisions for businesses",
    template: "%s",
  },
  description: "Size solar PV, batteries and EV charging, compare options against KPLC tariffs, and prepare proposals and supplier comparisons for Kenya and Africa.",
  applicationName: "StimaPulse",
  keywords: [
    "solar planning software",
    "solar sizing Kenya",
    "battery backup sizing",
    "EV charging infrastructure planning",
    "KPLC tariffs",
    "commercial solar Kenya",
    "solar water pumping",
    "energy planning Africa",
  ],
  authors: [{ name: "StimaPulse Engineering Team" }],
  creator: "StimaPulse",
  publisher: "StimaPulse",
  category: "Energy Engineering Software",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  // No `alternates` here on purpose: root metadata is inherited by every
  // route, so a canonical of "/" would have every public page declare the
  // homepage as its canonical URL. Each page sets its own via `pageMetadata`.
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/icon.png", type: "image/png", sizes: "192x192" },
    ],
    shortcut: "/favicon.ico",
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "StimaPulse",
  },
  manifest: "/site.webmanifest",
  // Search console ownership tags, set per environment without code changes.
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
  },
  openGraph: {
    title: "StimaPulse | Energy decisions for businesses",
    description: "Size solar PV, batteries and EV charging, compare options against KPLC tariffs, and prepare proposals and supplier comparisons for Kenya and Africa.",
    url: "/",
    siteName: "StimaPulse",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "StimaPulse - solar, backup power and EV charging decisions for businesses",
      },
    ],
    locale: "en_KE",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "StimaPulse | Energy decisions for businesses",
    description: "Size solar PV, batteries and EV charging, compare options against KPLC tariffs, and prepare proposals and supplier comparisons for Kenya and Africa.",
    images: ["/og-image.png"],
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Nonce CSP is generated for each request. Static HTML cannot carry the
  // matching nonce, so every page using this layout must render at request time.
  await connection();
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`h-full antialiased ${inter.variable} ${gelasio.variable} ${sourceSans.variable}`}
    >
      <body className="min-h-full flex flex-col">
        <a href="#main-content" className="skip-link">Skip to main content</a>
        <AdvancedPrivacyConsent>
          {children}
          <ConsentAnalytics />
        </AdvancedPrivacyConsent>
        <PwaRegister />
      </body>
    </html>
  );
}
