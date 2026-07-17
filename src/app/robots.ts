import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots { return { rules: { userAgent: "*", allow: "/", disallow: ["/workspace/", "/auth/", "/api/"] }, sitemap: "https://energymonitoringdashboard.vercel.app/sitemap.xml" }; }
