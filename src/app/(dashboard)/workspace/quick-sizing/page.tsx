import { redirect } from "next/navigation";
import { studioHrefWith, studioPrefillFromQuery } from "@/features/studio/prefill";

export const dynamic = "force-dynamic";

/**
 * Quick quote is now the Design studio's "Your system" step. Old links keep
 * working: backup hours, the electricity price and the project travel along.
 */
export default async function QuickSizingPage({ searchParams }: { searchParams: Promise<{ kw?: string; backup?: string; tariff?: string; daily?: string; essential?: string; site?: string }> }) {
  const query = await searchParams;
  const href = studioHrefWith(studioPrefillFromQuery(query) ?? {});
  const site = query.site ? `${href.includes("?") ? "&" : "?"}site=${encodeURIComponent(query.site)}` : "";
  redirect(`${href}${site}`);
}
