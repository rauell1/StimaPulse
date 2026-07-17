import type { Metadata } from "next";
import { DM_Sans, Fraunces } from "next/font/google";
import { ConsentAnalytics } from "@/features/authentication/components/recovery-form";
import "./globals.css";

const bodyFont = DM_Sans({
  variable: "--font-body",
  subsets: ["latin"],
});

const displayFont = Fraunces({
  variable: "--font-display",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://energymonitoringdashboard.vercel.app"),
  title: "SafariCharge V2 | Energy decisions, made clear",
  description: "A focused workspace for planning solar, storage, and EV infrastructure across Africa.",
  alternates: { canonical: "/" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${bodyFont.variable} ${displayFont.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <ConsentAnalytics />
      </body>
    </html>
  );
}
