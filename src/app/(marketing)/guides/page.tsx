import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { GUIDES } from "@/features/marketing/guides";
import { pageMetadata } from "@/features/marketing/metadata";
import { JsonLd, absoluteUrl, breadcrumbLd } from "@/features/marketing/structured-data";
import { NextStep } from "@/features/marketing/components/next-step";
import styles from "@/features/marketing/public.module.css";

const description = "Practical guides to solar PV sizing, battery backup, EV charging, commercial solar, solar water pumping and Kenya electricity tariffs.";

export const metadata: Metadata = pageMetadata({
  title: "Solar, battery and EV charging guides", description, path: "/guides",
  keywords: ["solar guide Kenya", "EV charging guide", "battery backup guide", "solar for business Kenya", "renewable energy planning Africa"],
});

export default function GuidesPage() {
  return <PublicShell>
    <header className={`${styles.pageHero} shell`}><p className="eyebrow"><span /> Guides</p><h1>Solar, storage and EV charging, explained.</h1><p>{description} Each guide shows how StimaPulse turns your data into a sized, costed plan.</p></header>
    <section className={`${styles.related} shell`} aria-label="All guides"><ul>{GUIDES.map(guide => <li key={guide.path}><Link href={guide.path}><strong>{guide.label}</strong><span>{guide.summary}</span></Link></li>)}</ul></section>
    <NextStep />
    <JsonLd data={[breadcrumbLd([{ name: "Guides", path: "/guides" }]), { "@type": "ItemList", name: "StimaPulse guides", itemListElement: GUIDES.map((guide, index) => ({ "@type": "ListItem", position: index + 1, name: guide.label, url: absoluteUrl(guide.path) })) }]} />
  </PublicShell>;
}
