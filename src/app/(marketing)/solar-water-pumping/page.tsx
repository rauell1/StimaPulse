import type { Metadata } from "next";
import { GuidePage, type Faq } from "@/features/marketing/components/guide-page";
import { pageMetadata } from "@/features/marketing/metadata";

const title = "Solar water pumping and borehole pump sizing";
const description = "Use StimaPulse to size a solar water pump for a borehole, farm, school or community in Kenya: total dynamic head, daily water demand, PV array size, tank storage and diesel savings.";

export const metadata: Metadata = pageMetadata({
  title, description, path: "/solar-water-pumping",
  keywords: ["solar water pump Kenya", "solar borehole pump sizing", "solar irrigation pump", "total dynamic head calculation", "solar pump sizing calculator", "solar pumping Africa", "replace diesel water pump"],
});

const faqs: Faq[] = [
  { question: "How do I size a solar borehole pump?", answer: "Start with the daily water volume you need and the total dynamic head: the static water level, drawdown while pumping, the height to the tank or outlet, pipe friction and any required outlet pressure. Pump power follows from flow and head, and the PV array is sized from pump energy and the site's peak sun hours." },
  { question: "What is total dynamic head (TDH)?", answer: "TDH is the total height the pump must lift water, including the depth to water while pumping, the elevation to the outlet, friction losses in the pipe and the pressure needed at the outlet. StimaPulse calculates pipe friction using the Hazen-Williams method." },
  { question: "Should I use a water tank or batteries?", answer: "Storing water in an elevated tank is usually cheaper and longer-lasting than storing electricity in batteries for pumping. StimaPulse compares tank storage with battery autonomy so you can choose the lower-cost option for your hours of supply." },
  { question: "How much diesel can a solar pump save?", answer: "StimaPulse estimates the diesel fuel a solar pump displaces and the levelized cost of water per cubic metre, so you can compare it directly with your current generator running costs." },
];

export default function SolarWaterPumpingPage() {
  return <GuidePage path="/solar-water-pumping" eyebrow="Solar water pumping" seoTitle={title} description={description}
    title="Pump the water you need, powered by the sun."
    intro="Boreholes for farms, schools, health facilities and communities often run on expensive diesel. StimaPulse sizes the pump, solar array and storage from your head and daily water demand, and shows the cost per cubic metre."
    faqs={faqs}
    sections={[
      { kicker: "Demand", title: "Daily water requirement", text: "Volume per day for irrigation, livestock, households or institutions sets the pumping duty." },
      { kicker: "Head", title: "Total dynamic head", text: "Static water level, drawdown, discharge elevation, pipe friction (Hazen-Williams) and outlet pressure are combined into the head the pump must deliver." },
      { kicker: "Pump", title: "Match pump and motor power", text: "Hydraulic energy and pump efficiency give the electrical power the motor needs, avoiding undersized pumps that cannot reach the tank." },
      { kicker: "Solar", title: "Size the PV array", text: "The array is sized from pump energy, peak sun hours and regional heat and soiling derates.", href: "/solar-sizing", linkLabel: "How solar sizing works" },
      { kicker: "Storage", title: "Tank or battery", text: "Compare elevated tank storage with battery autonomy for night-time or cloudy-day supply.", href: "/battery-storage", linkLabel: "Battery storage guide" },
      { kicker: "Cost", title: "Cost per cubic metre", text: "Levelized cost of water and diesel fuel displacement make the comparison with your current pump clear." },
    ]} />;
}
