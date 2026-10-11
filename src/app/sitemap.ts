import { publicAppOrigin } from "@/lib/config/public-origin";
import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base =
    publicAppOrigin();
  const now = new Date();

  const routes = ["", "/solutions", "/solutions/schools", "/deliverables", "/how-it-works", "/methodology", "/trust", "/company", "/contact", "/privacy", "/terms", "/cookie-policy"];
  return routes.map((route, index) => ({
      url: `${base}${route}`,
      lastModified: now,
      changeFrequency: index === 0 ? "weekly" as const : "monthly" as const,
      priority: index === 0 ? 1 : index < 7 ? 0.8 : 0.4,
    }));
}
