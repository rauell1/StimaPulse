import { publicAppOrigin } from "@/lib/config/public-origin";
import { PRO_CHECKOUT_URL, PRO_PRICE_KES } from "@/features/marketing/offer";

type Json = Record<string, unknown>;

/**
 * Renders schema.org JSON-LD for search engines and AI crawlers.
 *
 * The payload escapes `<` so page data can never close the script element.
 * JSON-LD is a data block, not executed script, so it needs no CSP nonce and
 * pages using it can be prerendered.
 */
export function JsonLd({ data }: { data: Json | Json[] }) {
  const graph = Array.isArray(data) ? { "@context": "https://schema.org", "@graph": data } : { "@context": "https://schema.org", ...data };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, "\\u003c") }} />;
}

export function absoluteUrl(path: string) {
  return new URL(path, publicAppOrigin()).toString();
}

export function organizationLd(): Json {
  const url = publicAppOrigin();
  return {
    "@type": "Organization",
    "@id": `${url}/#organization`,
    name: "StimaPulse",
    alternateName: "Stima Pulse",
    url,
    logo: {
      "@type": "ImageObject",
      url: `${url}/logo.png`,
      width: 512,
      height: 512,
    },
    description: "StimaPulse is planning and decision software for solar PV, battery storage, solar water pumping and EV charging infrastructure in Kenya and across Africa.",
    sameAs: ["https://github.com/rauell1/stimapulse"],
    areaServed: [{ "@type": "Country", name: "Kenya" }, { "@type": "Place", name: "Africa" }],
    knowsAbout: ["Solar PV system sizing", "Battery energy storage", "EV charging infrastructure", "Electricity tariffs in Kenya", "Solar water pumping", "Commercial and industrial solar"],
    contactPoint: [
      { "@type": "ContactPoint", contactType: "sales", email: "hello@stimapulse.com", areaServed: "KE", availableLanguage: "English" },
      { "@type": "ContactPoint", contactType: "customer support", email: "support@stimapulse.com", areaServed: "KE", availableLanguage: "English" },
    ],
  };
}

export function websiteLd(): Json {
  const url = publicAppOrigin();
  return {
    "@type": "WebSite",
    "@id": `${url}/#website`,
    name: "StimaPulse",
    alternateName: ["Stima Pulse", "stimapulse.com"],
    description: "Solar PV, battery backup, water pumping and EV charging planning software for Kenyan businesses.",
    url,
    inLanguage: "en",
    publisher: { "@id": `${url}/#organization` },
  };
}

export function softwareLd(): Json {
  const url = publicAppOrigin();
  return {
    "@type": "SoftwareApplication",
    "@id": `${url}/#software`,
    name: "StimaPulse",
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "Energy planning software",
    operatingSystem: "Web browser",
    url,
    image: `${url}/og-image.png`,
    description: "Estimate and plan solar, battery backup and EV charging for a business from its electricity bill, see cost, savings and payback against reviewed Kenyan tariffs, and compare supplier quotes.",
    featureList: ["Solar PV and battery sizing", "EV charging demand and tariff analysis", "KPLC tariff comparison", "Equipment compatibility checks", "Solar water pumping sizing", "Proposal and procurement records"],
    isAccessibleForFree: true,
    offers: [
      { "@type": "Offer", name: "Free", price: "0", priceCurrency: "KES", url: `${url}/pricing`, description: "Free solar calculator with no account, and a free workspace plan." },
      {
        "@type": "Offer",
        name: "Pro",
        price: String(PRO_PRICE_KES),
        priceCurrency: "KES",
        priceSpecification: { "@type": "UnitPriceSpecification", price: String(PRO_PRICE_KES), priceCurrency: "KES", referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode: "MON" } },
        url: PRO_CHECKOUT_URL,
        description: "One month of Pro for a whole organization, paid once by M-Pesa while StimaPulse is in testing.",
      },
    ],
    publisher: { "@id": `${url}/#organization` },
  };
}

export function breadcrumbLd(items: readonly { name: string; path: string }[]): Json {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [{ name: "Home", path: "/" }, ...items].map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, item: absoluteUrl(item.path) })),
  };
}

export function faqLd(faqs: readonly { question: string; answer: string }[]): Json {
  return {
    "@type": "FAQPage",
    mainEntity: faqs.map(faq => ({ "@type": "Question", name: faq.question, acceptedAnswer: { "@type": "Answer", text: faq.answer } })),
  };
}

export function webPageLd({
  title,
  description,
  path,
  speakableSelectors = ["h1", "header p"],
}: {
  title: string;
  description: string;
  path: string;
  speakableSelectors?: readonly string[];
}): Json {
  const url = publicAppOrigin();
  return {
    "@type": "WebPage",
    "@id": `${absoluteUrl(path)}#webpage`,
    url: absoluteUrl(path),
    name: title,
    description,
    inLanguage: "en",
    isPartOf: { "@id": `${url}/#website` },
    about: { "@id": `${url}/#software` },
    publisher: { "@id": `${url}/#organization` },
    speakable: { "@type": "SpeakableSpecification", cssSelector: [...speakableSelectors] },
  };
}

export function videoLd({
  name,
  description,
  contentPath,
  thumbnailPath,
  uploadDate,
  duration,
}: {
  name: string;
  description: string;
  contentPath: string;
  thumbnailPath: string;
  uploadDate: string;
  duration: string;
}): Json {
  const url = publicAppOrigin();
  return {
    "@type": "VideoObject",
    name,
    description,
    contentUrl: absoluteUrl(contentPath),
    embedUrl: absoluteUrl("/"),
    thumbnailUrl: [absoluteUrl(thumbnailPath)],
    uploadDate,
    duration,
    inLanguage: "en",
    publisher: { "@id": `${url}/#organization` },
  };
}
