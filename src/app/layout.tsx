import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Fraunces } from "next/font/google";
import { ConsentAnalytics } from "@/features/authentication/components/recovery-form";
import "./globals.css";

const bodyFont = Plus_Jakarta_Sans({
  variable: "--font-body",
  subsets: ["latin"],
  display: "swap",
  preload: true,
});

const displayFont = Fraunces({
  variable: "--font-display",
  subsets: ["latin"],
  display: "swap",
  preload: true,
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_BASE_URL ?? "https://safaricharge.app"),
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
      { url: "/logo.png", type: "image/png", sizes: "192x192" },
    ],
    shortcut: "/favicon.ico",
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${bodyFont.variable} ${displayFont.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <a href="#main-content" className="skip-link">Skip to main content</a>
        {children}
        <ConsentAnalytics />
      </body>
    </html>
  );
}
