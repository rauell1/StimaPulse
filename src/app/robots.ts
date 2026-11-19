import { publicAppOrigin } from "@/lib/config/public-origin";
import type { MetadataRoute } from "next";

const PRIVATE = ["/workspace/", "/account", "/auth/", "/api/", "/exchange/", "/team-invitation", "/newsletter/", "/waitlist/"];

export default function robots(): MetadataRoute.Robots {
  const base = publicAppOrigin();
  return {
    // Search and AI answer engines may read every public page; signed-in areas stay out.
    rules: [
      { userAgent: "*", allow: ["/", "/api/docs", "/llms.txt", "/llms-full.txt"], disallow: PRIVATE },
      {
        userAgent: [
          "GPTBot",
          "ChatGPT-User",
          "ClaudeBot",
          "PerplexityBot",
          "Google-Extended",
          "Applebot-Extended",
          "CCBot",
        ],
        allow: ["/", "/api/docs", "/llms.txt", "/llms-full.txt", "/articles/", "/guides/", "/solar/", "/tools/"],
        disallow: PRIVATE,
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
