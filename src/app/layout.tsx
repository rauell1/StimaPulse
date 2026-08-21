import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Fraunces } from "next/font/google";
import { ConsentAnalytics } from "@/features/authentication/components/recovery-form";
import { auth } from "@/lib/auth";
import { isPrivacyAdminEmail } from "@/features/privacy-consent/admin";
import { AdvancedPrivacyConsent } from "@/features/privacy-consent/components/AdvancedPrivacyConsent";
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
  metadataBase: new URL("https://energymonitoringdashboard.vercel.app"),
  title: {
    default: "SafariCharge V2.1 | Energy decisions, made clear",
    template: "%s | SafariCharge V2.1",
  },
  description: "A focused workspace for planning solar, storage, and EV infrastructure across Africa.",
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
  alternates: { canonical: "/" },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/icon.png", type: "image/png", sizes: "192x192" },
    ],
    shortcut: "/favicon.ico",
    apple: [
      { url: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  manifest: "/site.webmanifest",
  openGraph: {
    title: "SafariCharge V2.1 | Energy decisions, made clear",
    description: "A focused workspace for planning solar, storage, and EV infrastructure across Africa.",
    url: "https://energymonitoringdashboard.vercel.app",
    siteName: "SafariCharge V2.1",
    images: [
      {
        url: "/opengraph-image.png",
        width: 1200,
        height: 630,
        alt: "SafariCharge V2.1 - Energy decisions, made clear.",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "SafariCharge V2.1 | Energy decisions, made clear",
    description: "A focused workspace for planning solar, storage, and EV infrastructure across Africa.",
    images: ["/opengraph-image.png"],
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let adminEmail: string | undefined;
  try {
    const { data: session } = await auth.getSession();
    adminEmail = session?.user?.email;
  } catch {
    // Consent must remain available even if authentication is temporarily down.
  }
  const isPrivacyAdmin = isPrivacyAdminEmail(adminEmail);

  const content = isPrivacyAdmin ? (
    <AdvancedPrivacyConsent>{children}</AdvancedPrivacyConsent>
  ) : (
    <>
      {children}
      <ConsentAnalytics />
    </>
  );

  return (
    <html
      lang="en"
      className={`${bodyFont.variable} ${displayFont.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <a href="#main-content" className="skip-link">Skip to main content</a>
        {content}
      </body>
    </html>
  );
}
