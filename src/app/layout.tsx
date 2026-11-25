import { publicAppOrigin } from "@/lib/config/public-origin";
import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { ConsentAnalytics } from "@/features/privacy-consent/components/ConsentAnalytics";
import { AdvancedPrivacyConsent } from "@/features/privacy-consent/components/AdvancedPrivacyConsent";
import { PwaRegister } from "@/features/pwa/pwa-register";
import "./globals.css";

// Self-hosted brand fonts via next/font (no external browser requests).
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap", weight: ["500", "600", "700", "800"] });
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap", preload: false, weight: ["500", "600"] });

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
    default: "StimaPulse | Solar, Battery & Energy Planning for Kenya",
    template: "%s",
  },
  description: "Free open-source solar PV, battery backup, water pumping and EV charging planning software built for Kenya. Compare options against reviewed KPLC tariffs across all 47 counties and export client proposals in KES.",
  applicationName: "StimaPulse",
  keywords: [
    "solar planning software Kenya",
    "solar sizing Kenya",
    "KPLC tariffs",
    "EPRA electricity tariffs Kenya",
    "commercial solar Kenya",
    "battery backup sizing Kenya",
    "solar water pumping Kenya",
    "EV charging Kenya",
    "47 counties solar Kenya",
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
    title: "StimaPulse | Solar, Battery & Energy Planning for Kenya",
    description: "Free open-source solar PV, battery backup, water pumping and EV charging planning built for Kenya's KPLC tariffs and all 47 counties.",
    url: "/",
    siteName: "StimaPulse",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "StimaPulse - solar, backup power and EV charging planning for Kenya",
      },
    ],
    locale: "en_KE",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "StimaPulse | Solar, Battery & Energy Planning for Kenya",
    description: "Free open-source solar PV, battery backup, water pumping and EV charging planning built for Kenya's KPLC tariffs and all 47 counties.",
    images: ["/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Public pages are prerendered and cached (src/proxy.ts gives them the fixed
  // public policy). Pages that use the per-request nonce opt in to request-time
  // rendering in their own layouts (auth, team-invitation, account, dashboard).
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`h-full antialiased ${inter.variable} ${jakarta.variable} ${jetbrainsMono.variable}`}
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
