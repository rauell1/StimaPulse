import type { ReactNode } from "react";
import { JsonLd, organizationLd, websiteLd } from "@/features/marketing/structured-data";

/** Site-wide structured data for every public marketing page. Kept here because PublicShell is also used by client error pages. */
export default function MarketingLayout({ children }: { children: ReactNode }) {
  return <>{children}<JsonLd data={[organizationLd(), websiteLd()]} /></>;
}
