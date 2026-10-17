import { publicAppOrigin } from "@/lib/config/public-origin";
import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { ConsentAnalytics } from "@/features/authentication/components/recovery-form";
import { AdvancedPrivacyConsent } from "@/features/privacy-consent/components/AdvancedPrivacyConsent";
import { PwaRegister } from "@/features/pwa/pwa-register";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#13241F",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

const metadataBaseUrl = publicAppOrigin();

export const metadata: Metadata = {
  metadataBase: new URL(metadataBaseUrl),
  title: {
    default: "StimaPulse | Energy decisions for businesses",
    template: "%s | StimaPulse",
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
      className="h-full antialiased"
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
