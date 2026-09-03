import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base =
    process.env.APP_BASE_URL || "https://safaricharge.app";

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/workspace/", "/auth/", "/api/"],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}
