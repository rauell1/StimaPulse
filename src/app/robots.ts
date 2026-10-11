import { publicAppOrigin } from "@/lib/config/public-origin";
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base =
    publicAppOrigin();

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/workspace/", "/auth/", "/api/"],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}
