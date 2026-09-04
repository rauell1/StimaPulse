import type { Metadata } from "next";
import { pageMetadata } from "@/features/marketing/metadata";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { ContactForm } from "@/features/marketing/components/contact-form";
import styles from "@/features/marketing/public.module.css";
export const metadata: Metadata = pageMetadata({ title: "Request an assessment", description: "Start an institutional solar, storage, or EV infrastructure assessment with SafariCharge.", path: "/contact" });
export default function ContactPage(){return <PublicShell><header className={`${styles.pageHero} shell`}><p className="eyebrow"><span /> Request an assessment</p><h1>Bring the site, the fleet, or the RFQ.</h1><p>We will ask only for the project information needed to understand the decision and its next credible step.</p></header><section className={`${styles.callout} shell`}><div><h2>What helps us prepare</h2><p>Organization and site, current utility or fuel use, project objective, fleet schedule where relevant, existing PV or backup assets, target date, and any RFQ or supplier proposal already available.</p></div><ContactForm /></section></PublicShell>}
