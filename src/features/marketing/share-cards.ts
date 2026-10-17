import { ARTICLES, articleBySlug, formatArticleDate } from "./articles";
import { COUNTIES, ZONE_LABEL, countyBySlug } from "./counties";
import { GUIDES } from "./guides";

/**
 * Text for each public page's generated share image (Open Graph card).
 *
 * Only paths listed here get a card, so the image route can never be made
 * to render arbitrary text under the StimaPulse brand. Pages without a card,
 * such as the legal notices, keep the site-wide default image.
 */
export interface ShareCard {
  eyebrow: string;
  title: string;
  subtitle: string;
}

const STATIC_CARDS: Record<string, ShareCard> = {
  "/": { eyebrow: "Solar, backup power and EV charging", title: "Energy decisions, made simple.", subtitle: "From your electricity bill to the right system, for Kenyan businesses." },
  "/guides": { eyebrow: "Guides", title: "Solar, storage and EV charging, explained.", subtitle: "Practical guides for Kenyan and African sites." },
  "/solutions": { eyebrow: "Solutions", title: "Solar and backup power for your type of business.", subtitle: "Shops, hotels, factories, farms, schools, clinics and fleets." },
  "/solutions/schools": { eyebrow: "Schools", title: "A solar decision pack for your school.", subtitle: "Sizing, costs, procurement and an engineering review boundary." },
  "/deliverables": { eyebrow: "What you get", title: "Estimates, plans, reports and fair quote comparisons.", subtitle: "Useful at every step, and clear about what is free." },
  "/how-it-works": { eyebrow: "How it works", title: "From your electricity bill to the right system.", subtitle: "Estimate free, plan properly, compare supplier quotes." },
  "/methodology": { eyebrow: "Methodology", title: "Inputs, calculations and uncertainty, in the open.", subtitle: "How StimaPulse turns site data into decisions." },
  "/trust": { eyebrow: "Trust and security", title: "Security, privacy and evidence you can check.", subtitle: "Availability, operations and disclosed gaps." },
  "/company": { eyebrow: "About", title: "Clear thinking about energy, for every business.", subtitle: "Plain answers, real Kenyan numbers, nothing hidden." },
  "/pricing": { eyebrow: "Pricing", title: "Start free. Pay only when you are ready to buy.", subtitle: "Free calculator and workspace, Pro for reports and supplier quotes." },
  "/contact": { eyebrow: "Talk to us", title: "Tell us what you are trying to decide.", subtitle: "Workspace access, Pro plans and supplier quotes." },
  "/tools/solar-calculator": { eyebrow: "Free solar calculator", title: "How much solar do you need?", subtitle: "Panels, inverter, battery, EV charging and savings from your KPLC bill." },
  "/articles": { eyebrow: "Articles", title: "Energy decisions, worked through.", subtitle: "Solar, battery storage, EV charging and KPLC tariffs in Kenya." },
  "/solar": { eyebrow: "Solar by county", title: "Solar in all 47 Kenyan counties.", subtitle: "Monthly sun hours, system output and design points for your county." },
};

function guideCard(path: string): ShareCard | null {
  const guide = GUIDES.find(item => item.path === path);
  return guide ? { eyebrow: "Guide", title: guide.label, subtitle: guide.summary } : null;
}

function countyCard(path: string): ShareCard | null {
  const match = /^\/solar\/([a-z-]+)$/.exec(path);
  const county = match ? countyBySlug(match[1]) : undefined;
  return county ? { eyebrow: `${ZONE_LABEL[county.zone]} climate · ${county.town}`, title: `Solar in ${county.name} County`, subtitle: "Monthly sun hours, system output, battery backup and savings." } : null;
}

function articleCard(path: string): ShareCard | null {
  const match = /^\/articles\/([a-z0-9-]+)$/.exec(path);
  const article = match ? articleBySlug(match[1]) : undefined;
  return article ? { eyebrow: `Article · ${formatArticleDate(article.published)}`, title: article.title, subtitle: article.tags.join(" · ") } : null;
}

export function shareCardFor(path: string): ShareCard | null {
  return STATIC_CARDS[path] ?? countyCard(path) ?? articleCard(path) ?? guideCard(path);
}

/** URL of a page's generated share image, or null when the page uses the default. */
export function shareImagePath(path: string): string | null {
  return shareCardFor(path) ? `/og${path === "/" ? "" : path}` : null;
}

/** Every path with a card, for tests. */
export function shareCardPaths(): string[] {
  return [...new Set([...Object.keys(STATIC_CARDS), ...GUIDES.map(guide => guide.path), ...COUNTIES.map(county => `/solar/${county.slug}`), ...ARTICLES.map(article => `/articles/${article.slug}`)])];
}
