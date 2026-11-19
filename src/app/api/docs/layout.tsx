import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMetadata } from "@/features/marketing/metadata";

export const metadata: Metadata = pageMetadata({
  title: "Developer API",
  description: "OpenAPI 3.1 reference for StimaPulse energy simulation, battery health, and regional utility tariff APIs.",
  path: "/api/docs",
});

export default function ApiDocsLayout({ children }: { children: ReactNode }) {
  return children;
}
