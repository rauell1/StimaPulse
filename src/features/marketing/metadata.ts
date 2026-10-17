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
  // A title that already carries the brand (the homepage) is used as is:
  // `absolute` stops the root layout's `%s | StimaPulse` template from
  // appending the brand a second time.
  const branded = title.includes("StimaPulse");
  const fullTitle = branded ? title : `${title} | StimaPulse`;
  return {
    title: branded ? { absolute: title } : title,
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
      images: [{ url: image, width: 1200, height: 630, alt: card ? `${card.title} | StimaPulse` : "StimaPulse - solar, backup power and EV charging decisions for businesses" }],
    },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: [image] },
  };
}
