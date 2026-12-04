import { publicAppOrigin } from "@/lib/config/public-origin";
import { ARTICLES } from "@/features/marketing/articles";
import { COUNTIES } from "@/features/marketing/counties";
import { GUIDES } from "@/features/marketing/guides";
import type { MetadataRoute } from "next";

/** Date the public content last changed. Update it when public pages change, so crawlers see a truthful lastModified. */
const CONTENT_UPDATED = new Date("2026-12-04");

export default function sitemap(): MetadataRoute.Sitemap {
  const base = publicAppOrigin();
  const entry = (route: string, priority: number, changeFrequency: "weekly" | "monthly" | "yearly") =>
    ({ url: `${base}${route}`, lastModified: CONTENT_UPDATED, changeFrequency, priority });
  return [
    entry("", 1, "weekly"),
    entry("/llms.txt", 0.9, "weekly"),
    entry("/llms-full.txt", 0.9, "weekly"),
    entry("/guides", 0.9, "weekly"),
    ...GUIDES.map(guide => entry(guide.path, 0.9, guide.path === "/kenya-electricity-tariffs" ? "weekly" : "monthly")),
    entry("/articles", 0.8, "weekly"),
    ...ARTICLES.map(article => ({ url: `${base}/articles/${article.slug}`, lastModified: new Date(article.updated ?? article.published), changeFrequency: "monthly" as const, priority: 0.8 })),
    ...COUNTIES.map(county => entry(`/solar/${county.slug}`, 0.7, "monthly")),
    ...["/solutions", "/pricing", "/solutions/schools", "/deliverables", "/how-it-works", "/methodology", "/trust"].map(route => entry(route, 0.8, "monthly")),
    ...["/company", "/contact"].map(route => entry(route, 0.6, "monthly")),
    ...["/privacy", "/terms", "/cookie-policy"].map(route => entry(route, 0.3, "yearly")),
  ];
}
