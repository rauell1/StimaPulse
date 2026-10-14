import { publicAppOrigin } from "@/lib/config/public-origin";
import type { MetadataRoute } from "next";

const PRIVATE = ["/workspace/", "/account", "/auth/", "/api/", "/exchange/", "/team-invitation", "/newsletter/", "/waitlist/"];

export default function robots(): MetadataRoute.Robots {
  const base = publicAppOrigin();
  return {
    // Search and AI answer engines may read every public page; signed-in areas stay out.
    rules: [{ userAgent: "*", allow: ["/", "/api/docs"], disallow: PRIVATE }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
