import type { Metadata } from "next";
import { GuidePage, type Faq } from "@/features/marketing/components/guide-page";
import { pageMetadata } from "@/features/marketing/metadata";

const title = "Solar PV and battery sizing in Kenya";
const description = "How to size solar panels, inverters and batteries for a home, school, business or fleet depot in Kenya with StimaPulse, using your real load, site solar data and KPLC tariffs.";

export const metadata: Metadata = pageMetadata({
  title, description, path: "/solar-sizing",
  keywords: ["solar sizing Kenya", "solar system size calculator", "solar panel sizing", "inverter sizing", "solar battery sizing", "hybrid solar system Kenya", "how many solar panels do I need", "off-grid solar sizing Africa"],
});

const faqs: Faq[] = [
  { question: "How many solar panels do I need?", answer: "Divide the daily energy you want solar to supply (kWh per day) by the usable solar energy at your site (peak sun hours) and by a system performance factor that accounts for heat, dust, wiring and inverter losses. The result is the PV array size in kWp; divide by the panel rating to get the panel count. StimaPulse does this using solar resource data for your coordinates rather than a single national average." },
  { question: "How do I size a solar inverter?", answer: "The inverter must carry your highest simultaneous load, handle motor and pump starting surges, and accept the PV array within its voltage and current limits. StimaPulse checks PV string voltage and current against the selected inverter model and flags failed or unassessed checks before a result is accepted." },
  { question: "Do I need batteries with solar in Kenya?", answer: "Only if you need power at night or during outages, or want to shift solar energy into evening use. Grid-tied systems without batteries can still cut daytime bills. StimaPulse compares solar-only, solar with storage and grid or generator combinations so you can see what batteries actually add." },
  { question: "What information do I need to size a solar system?", answer: "A recent electricity bill or meter readings, a list of the main loads and when they run, your site location, and any backup requirement. A measured load profile from a meter or data logger gives the most reliable result; StimaPulse accepts reviewed CSV readings." },
  { question: "Is an online solar calculator enough to buy a system?", answer: "No. Online sizing is a planning estimate. Before purchase, a licensed installer or engineer should survey the roof or ground area, check structural capacity, earthing and protection, and confirm the final equipment and wiring design." },
];

export default function SolarSizingPage() {
  return <GuidePage path="/solar-sizing" eyebrow="Solar sizing" seoTitle={title} description={description}
    title="Size solar and batteries from real demand, not guesswork."
    intro="Correct solar sizing starts with how much energy you use, when you use it and how much sun your exact site receives. StimaPulse turns bills, load lists and meter data into a sized PV array, inverter and battery bank you can compare and defend."
    faqs={faqs}
    sections={[
      { kicker: "Step 1", title: "Measure the load", text: "Daily energy (kWh), peak demand (kW) and the hourly profile decide everything else. Daytime loads suit direct solar; evening loads need storage or grid.", bullets: ["Monthly bills and KPLC tariff class", "Appliance and equipment schedules", "Meter or logger readings as CSV"] },
      { kicker: "Step 2", title: "Use your site's solar resource", text: "Solar output depends on location, tilt, shading, heat and dust. StimaPulse uses NASA POWER solar resource data for your coordinates and applies temperature and soiling derates instead of one fixed national figure." },
      { kicker: "Step 3", title: "Match inverter and PV strings", text: "The inverter must cover peak and surge loads and accept the array's voltage and current. Exact-model checks show Pass, Failed or Not assessed for PV voltage, current, battery voltage and BMS protocol.", href: "/battery-storage", linkLabel: "How battery checks work" },
      { kicker: "Step 4", title: "Size storage for the job", text: "Batteries are sized for usable capacity, charge and discharge power and the hours of backup you need, not just nameplate kWh. Recharge after cloudy days and seasonal variation are screened explicitly." },
      { kicker: "Step 5", title: "Price it against your tariff", text: "Savings depend on your KPLC tariff, time-of-use windows, demand charges and levies. StimaPulse compares scenarios against reviewed tariff data and shows payback with the assumptions visible.", href: "/kenya-electricity-tariffs", linkLabel: "See reviewed KPLC tariffs" },
      { kicker: "Step 6", title: "Turn it into a decision", text: "Every saved calculation is versioned with its inputs, so the proposal, quote checks and later performance review all point to the same evidence." },
    ]} />;
}
