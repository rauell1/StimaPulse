import type { Metadata } from "next";
import { GuidePage, type Faq } from "@/features/marketing/components/guide-page";
import { pageMetadata } from "@/features/marketing/metadata";

const title = "EV charging infrastructure planning in Kenya";
const description = "Plan EV charging for electric fleets, buses, matatus and motorcycles in Kenya with StimaPulse: charger types, depot charging windows, grid capacity, solar and storage, OCPP and the KPLC e-mobility tariff.";

export const metadata: Metadata = pageMetadata({
  title, description, path: "/ev-charging",
  keywords: ["EV charging Kenya", "EV charging station planning", "electric bus charging", "electric fleet charging", "e-mobility tariff Kenya", "electric motorcycle charging", "DC fast charging Africa", "OCPP charging", "solar EV charging"],
});

const faqs: Faq[] = [
  { question: "How much charging power does an electric fleet need?", answer: "It depends on how much energy each vehicle uses per day, how long vehicles are parked, and how many charge at the same time. StimaPulse models charging windows and coincidence, so you do not pay for chargers and grid capacity the fleet will never use simultaneously." },
  { question: "What is the difference between AC and DC charging?", answer: "AC chargers rely on the vehicle's onboard charger and suit long dwell times such as overnight depot or workplace charging. DC chargers deliver higher power directly to the battery and suit short turnaround times, but cost more and place a larger load on the site supply." },
  { question: "Is there a special electricity tariff for EV charging in Kenya?", answer: "Yes. Kenya Power has a dedicated e-mobility tariff for EV charging, with lower night-time rates on the time-of-use schedule. See our reviewed tariff page for the rates and sources we use, and check the current gazetted values before signing contracts." },
  { question: "Can solar panels power EV charging?", answer: "Solar can supply daytime charging directly and reduce grid energy costs, while batteries can shift solar to evening charging or reduce peak demand. StimaPulse compares solar, storage, grid and charging schedules together." },
  { question: "What should EV charger installers specify?", answer: "At minimum: OCPP support for charger management, load management, metering and alarms, safety certification, warranties, local support and spares, training, and a path to expand. StimaPulse helps you document charging demand, grid impact and equipment assumptions in one project plan." },
];

export default function EvChargingPage() {
  return <GuidePage path="/ev-charging" eyebrow="EV charging" seoTitle={title} description={description}
    title="Charging that fits the fleet, the grid and the budget."
    intro="Electric buses, delivery vans, matatus and motorcycles only work if charging matches routes, dwell times and site power. StimaPulse turns fleet schedules into charging demand, connection scenarios and a phased infrastructure plan."
    faqs={faqs}
    sections={[
      { kicker: "Demand", title: "Start from routes and dwell time", text: "Daily distance, vehicle battery size and parking windows decide energy and charging power per vehicle.", bullets: ["Depot and overnight charging", "Opportunity and fast charging", "Phased fleet growth"] },
      { kicker: "Coincidence", title: "Size for simultaneous charging", text: "Not every vehicle charges at once. Charging-window and coincidence analysis prevents oversized chargers, transformers and connection upgrades." },
      { kicker: "Grid", title: "Check the site can supply it", text: "Charging load is added to the existing site demand to test transformer, protection and connection limits before equipment is ordered." },
      { kicker: "Tariff", title: "Charge when power is cheapest", text: "The KPLC e-mobility tariff and time-of-use windows reward night and off-peak charging. Scenarios show the cost of different charging schedules.", href: "/kenya-electricity-tariffs", linkLabel: "See e-mobility tariff rates" },
      { kicker: "Energy", title: "Add solar and storage where it pays", text: "Solar can cover daytime charging and batteries can cap peak demand. Compare them against grid-only charging with the same assumptions.", href: "/solar-sizing", linkLabel: "How solar sizing works" },
      { kicker: "Specifications", title: "Document site requirements clearly", text: "Record OCPP, load management, metering, alarms, safety and expansion requirements alongside your fleet charging and grid assumptions." },
    ]} />;
}
