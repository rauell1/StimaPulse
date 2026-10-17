import type { Metadata } from "next";
import { pageMetadata } from "@/features/marketing/metadata";
import { InformationPage } from "@/features/marketing/components/information-page";

export const metadata: Metadata = pageMetadata({
  title: "Solar and backup power by type of business",
  description: "What solar, batteries and EV charging mean for shops, offices, hotels, factories, farms, schools, clinics and fleets in Kenya, and what to check before you buy.",
  path: "/solutions",
});

export default function SolutionsPage() {
  return <InformationPage
    eyebrow="Solutions"
    title="Every business uses power differently. Start with yours."
    intro="The right system depends on when you use power, what has to keep running in an outage and how you are billed. Find your type of business below for what matters most, then try the free calculator with your own bill."
    sections={[
      {
        id: "shops-and-offices", kicker: "Retail and services", title: "Shops and offices",
        text: "Most of your power goes on lights, computers, fridges, tills and air conditioning during opening hours, which is exactly when solar produces. A system sized to your daytime use usually pays back fastest.",
        bullets: ["Size solar to daytime use, not the whole bill", "Add a small battery only for what must run in an outage", "Check your tariff: time-of-use rates change the savings"],
        href: "/articles/solar-for-businesses-and-institutions-kenya", linkLabel: "Solar for businesses, by sector",
      },
      {
        id: "hotels-and-lodges", kicker: "Hospitality", title: "Hotels and lodges",
        text: "Hot water, kitchens and evening guest loads dominate, and lodges off the grid often run generators for hours a day. Solar water heating and a solar and battery hybrid usually cut costs the most.",
        bullets: ["Tackle water heating before sizing panels", "Compare a hybrid system against generator fuel at current EPRA prices", "Plan backup around guest comfort, not the whole site"],
        href: "/articles/diesel-generator-vs-solar-hybrid", linkLabel: "Generator versus solar hybrid",
      },
      {
        id: "factories-and-workshops", kicker: "Industry", title: "Factories and workshops",
        text: "Commercial and industrial tariffs add demand charges and time-of-use rates, and motors draw heavy starting currents. Solar helps most when it covers daytime production and trims peak demand.",
        bullets: ["Read the demand charge on your bill first", "Shift flexible loads to cheaper hours", "Get the inverter and protection sized for motor loads"],
        href: "/articles/kplc-demand-charges-ci-customers", linkLabel: "KPLC demand charges explained",
      },
      {
        id: "farms-and-agribusiness", kicker: "Agriculture", title: "Farms and agribusiness",
        text: "Pumping, irrigation, milk cooling, cold rooms and poultry houses can often store water or cold instead of electricity, which makes solar much cheaper than running a battery or a diesel pump.",
        bullets: ["Store water in tanks and cold in ice banks where you can", "Size for the cloudiest month, usually July", "Compare against diesel at the current EPRA price"],
        href: "/articles/solar-for-farms-kenya", linkLabel: "Solar for farms",
      },
      {
        id: "schools-and-clinics", kicker: "Institutions", title: "Schools and clinics",
        text: "Schools use most of their power in daylight and term time. Clinics need dependable backup for vaccine fridges, lighting and equipment. Both benefit from plans that a board or management committee can approve.",
        bullets: ["Plan around term dates and holidays", "Give critical clinic loads their own backed-up circuit", "Share a clear report with the board before buying"],
        href: "/solutions/schools", linkLabel: "Planning support for schools",
      },
      {
        id: "fleets-and-ev-charging", kicker: "Transport", title: "Fleets and EV charging",
        text: "Electric boda bodas, vans and buses can cost far less per kilometre than petrol or diesel. The questions are how much charging power you need, when vehicles are parked and whether solar can cover daytime charging.",
        bullets: ["Work out daily charging energy per vehicle", "Use the KPLC e-mobility tariff for overnight charging", "Avoid demand charges by managing charging times"],
        href: "/articles/solar-for-ev-charging-kenya", linkLabel: "Solar and EV charging",
      },
    ]}
    disclosure={{ title: "A planning tool, not an installer", text: "StimaPulse helps you understand your options and compare suppliers. A qualified, licensed professional must still survey the site, design the electrical protection and install and commission the system." }}
  />;
}
