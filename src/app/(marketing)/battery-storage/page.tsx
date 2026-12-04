import type { Metadata } from "next";
import { GuidePage, type Faq } from "@/features/marketing/components/guide-page";
import { pageMetadata } from "@/features/marketing/metadata";

const title = "Battery backup and energy storage sizing";
const description = "Plan solar battery backup for power outages in Kenya with StimaPulse: usable capacity, backup hours, charge and discharge limits, lithium (LFP) batteries and generator integration.";

export const metadata: Metadata = pageMetadata({
  title, description, path: "/battery-storage",
  keywords: ["battery backup Kenya", "solar battery sizing", "lithium battery storage", "LFP battery", "backup power for outages", "battery energy storage system", "how long will my battery last", "inverter battery Kenya"],
});

const faqs: Faq[] = [
  { question: "How long will a battery power my building during an outage?", answer: "Roughly, the usable battery energy (kWh) divided by the load you keep running (kW). Usable energy is less than the nameplate rating because of depth-of-discharge limits and conversion losses, and the inverter's discharge power caps how much load can run at once. StimaPulse calculates backup hours from usable capacity, efficiency and discharge limits." },
  { question: "What is the difference between nameplate and usable battery capacity?", answer: "Nameplate capacity is the total energy the battery holds. Usable capacity is what the manufacturer allows you to use while protecting battery life. Sizing on nameplate alone is a common cause of systems that run out early." },
  { question: "Are lithium (LFP) batteries better than lead-acid?", answer: "Lithium iron phosphate (LFP) batteries generally allow deeper discharge, more cycles and higher efficiency than lead-acid, at a higher upfront price. The right choice depends on cycling, backup hours, temperature and budget, which StimaPulse lets you compare using the manufacturer's own ratings." },
  { question: "Can batteries recharge from solar after a cloudy day?", answer: "Only if the PV array has surplus energy beyond the daytime load. StimaPulse screens seasonal recharge so a battery bank is not sized larger than the solar array can refill." },
  { question: "Should I keep my generator if I add batteries?", answer: "Often yes, as backup for extended cloudy periods or very long outages. StimaPulse models generator-aware integration so the battery covers common outages and the generator covers rare long ones." },
];

export default function BatteryStoragePage() {
  return <GuidePage path="/battery-storage" eyebrow="Battery storage" seoTitle={title} description={description}
    title="Backup power that lasts as long as you planned."
    intro="Batteries fail expectations when they are sized on nameplate kWh, paired with the wrong inverter or never fully recharged. StimaPulse sizes storage from usable capacity, power limits and your real outage needs."
    faqs={faqs}
    sections={[
      { kicker: "Need", title: "Define what must stay on", text: "List the essential loads during an outage, such as lighting, IT, refrigeration, water pumps and security, and for how many hours. That, not the whole building, sets the battery size." },
      { kicker: "Capacity", title: "Size on usable energy", text: "Usable capacity, round-trip efficiency and separate charge and discharge limits from the exact battery model are used in the calculation, not a generic rule of thumb." },
      { kicker: "Power", title: "Check the inverter can deliver it", text: "Discharge power and the inverter rating limit how much load runs at once. Battery voltage and BMS communication protocol are checked against the selected inverter." },
      { kicker: "Recharge", title: "Make sure solar can refill it", text: "Seasonal recharge screening confirms the PV array has enough surplus to recharge the bank, so storage is not oversized for the array.", href: "/solar-sizing", linkLabel: "How solar sizing works" },
      { kicker: "Life", title: "Plan replacement honestly", text: "Cycle and calendar life assumptions are explicit, and the estimated replacement year can be carried into the financial case instead of being ignored." },
      { kicker: "Resilience", title: "Combine grid, solar and generator", text: "Compare battery-only backup with generator support and grid charging to find the lowest-cost way to meet your resilience target." },
    ]} />;
}
