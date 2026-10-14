import type { Metadata } from "next";
import { shareCardFor, shareImagePath } from "./share-cards";

/**
 * Builds page metadata for a public route.
 *
 * Next.js inherits every unset metadata field from the root layout, so a
 * page that only sets `title`/`description` silently keeps the homepage's
 * `openGraph` (title, description, url) and would keep a root-level
 * canonical too. This helper makes each public page declare its own
 * canonical URL and Open Graph identity so search engines and link
 * previews describe the page a visitor actually opened.
 */
export function pageMetadata({
  title,
  description,
  path,
  keywords,
}: {
  title: string;
  description: string;
  path: `/${string}`;
  keywords?: readonly string[];
}): Metadata {
  // Pages with a share card get their own generated image; the rest keep the site-wide default.
  const card = shareCardFor(path);
  const image = shareImagePath(path) ?? "/og-image.png";
  // Titles that already carry the brand (the homepage, which sits in the same
  // segment as the root layout and so never picks up its `%s | StimaPulse`
  // template) must not have it appended twice.
  const fullTitle = title.includes("StimaPulse") ? title : `${title} | StimaPulse`;
  return {
    title,
    description,
    ...(keywords ? { keywords: [...keywords] } : {}),
    alternates: { canonical: path },
    openGraph: {
      title: fullTitle,
      description,
      url: path,
      siteName: "StimaPulse",
      type: "website",
      locale: "en_KE",
      images: [{ url: image, width: 1200, height: 630, alt: card ? `${card.title} | StimaPulse` : "StimaPulse - institutional energy and EV infrastructure decisions" }],
    },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: [image] },
  };
}
