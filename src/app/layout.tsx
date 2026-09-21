import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { ConsentAnalytics } from "@/features/authentication/components/recovery-form";
import { PwaRegister } from "@/features/pwa/pwa-register";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#13241F",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_BASE_URL || "https://safaricharge.app"),
  title: {
    default: "SafariCharge | Institutional energy decisions",
    template: "%s | SafariCharge",
  },
  description: "Plan, justify, procure, and monitor solar, storage, and EV charging infrastructure across Africa.",
  keywords: [
    "solar planning",
    "energy storage",
    "EV charging infrastructure",
    "Africa solar engineering",
    "clean energy decisions",
    "microgrid sizing",
  ],
  authors: [{ name: "SafariCharge Engineering Team" }],
  creator: "SafariCharge",
  publisher: "SafariCharge",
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
    title: "SafariCharge",
  },
  manifest: "/site.webmanifest",
  openGraph: {
    title: "SafariCharge | Institutional energy decisions",
    description: "Plan, justify, procure, and monitor solar, storage, and EV charging infrastructure across Africa.",
    url: "/",
    siteName: "SafariCharge",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "SafariCharge - institutional energy and EV infrastructure decisions",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "SafariCharge | Institutional energy decisions",
    description: "Plan, justify, procure, and monitor solar, storage, and EV charging infrastructure across Africa.",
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
        {children}
        <ConsentAnalytics />
        <PwaRegister />
      </body>
    </html>
  );
}
