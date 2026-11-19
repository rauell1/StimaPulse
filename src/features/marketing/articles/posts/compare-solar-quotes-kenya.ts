import type { Article } from "../types";

export const compareSolarQuotesKenya: Article = {
  slug: "compare-solar-quotes-kenya",
  title: "How to compare solar quotes in Kenya: price per kW is not the whole story",
  description: "Three quotes for the same roof can look KES 140,000 apart and turn out to be much closer. Here is how to compare them on cost per kWh, exact equipment, exclusions, warranties, surge protection and maintenance.",
  published: "2026-10-15",
  updated: "2026-10-17",
  tags: ["Solar quotes", "Procurement", "Solar sizing", "Kenya"],
  body: `
Most people compare solar quotes on the total price, or at best the price per kW. Both can mislead. Two quotes for the same need can differ in system size, equipment quality, what is included and what happens when something fails. The fair comparison is what each system costs **per kWh it will deliver**, for equipment you know, with nothing missing from the price.

## A worked example

Suppose a home or small office uses about 19 kWh a day in daylight and asks three suppliers to quote:

| | Quote A | Quote B | Quote C |
| --- | --- | --- | --- |
| Array | 5.0 kW | 6.2 kW (10 x 620 W) | 5.0 kW |
| Quoted price | KES 520,000 | KES 560,000 | KES 420,000 |
| Price per kW | KES 104,000 | KES 90,300 | KES 84,000 |
| Exclusions | None | None | Mounting, DC cabling and protection (about KES 75,000) |
| Real price | KES 520,000 | KES 560,000 | about KES 495,000 |

Quote C looks cheapest by KES 100,000, but once the excluded items are added it is only KES 25,000 below Quote A. Quote B looks dearest but has the lowest price per kW.

## Step 1: put every quote on cost per kWh

Across Kenya, each kW of panels produces about 1,400 kWh a year. Allowing for panels losing about 0.5% of their output each year, a kW produces roughly 33,000 kWh over 25 years.

| | Quote A | Quote B | Quote C (real price) |
| --- | --- | --- | --- |
| Output in the first year | about 7,000 kWh | about 8,700 kWh | about 7,000 kWh |
| Output over 25 years | about 165,000 kWh | about 204,000 kWh | about 165,000 kWh |
| Cost per kWh produced | KES 3.16 | KES 2.74 | KES 3.01 |
| Including one inverter replacement (example KES 100,000) | KES 3.77 | KES 3.23 | KES 3.62 |

All three are far below the KES 28.30 a domestic DC2 unit costs from KPLC, which is why solar pays. But the figures only hold if you **use** the output. Quote B produces about 24 kWh a day against a 19 kWh daytime need. Unless you add daytime loads or a battery, the extra panels mostly produce energy you cannot use, and the real cost per useful kWh is higher than the table shows. Size first, then compare.

## Step 2: insist on exact models

A quote that says "5 kW inverter, 620 W panels, lithium battery" cannot be checked. Ask for:

- The **manufacturer and model number** of the panels, inverter and battery, with datasheets.
- The **battery's usable capacity** in kWh, not just the nominal figure, and its rated cycle life.
- The **inverter's continuous and surge ratings**, so it can start your pumps and fridges.
- The **mounting system**, cable sizes and protection devices (DC isolators, surge protection, earthing).

With exact models you can compare like for like and check that the parts work together.

## Step 3: read the exclusions

Common items left out of cheaper quotes include mounting structures, cabling, trenching, the changeover or distribution board work, transport to site, commissioning and the first service. Ask each supplier to price the same complete scope, or add the missing items yourself before comparing.

## Step 4: compare warranties and support

| What to ask | Why it matters |
| --- | --- |
| Panel product and performance warranty | Product warranty covers defects; performance warranty covers output loss over 25 years or more. |
| Inverter warranty, and who handles claims | The inverter is the part most likely to fail; a claim through an overseas maker can take months. |
| Battery warranty in years and cycles or throughput | Both limits matter; the battery may hit its cycle limit before its years. |
| Workmanship warranty | Covers the installation itself: roof leaks, loose connections, poor earthing. |
| Response time for faults | A dead system for three weeks loses a month of savings. |

## Step 5: check the installer

Solar PV installers in Kenya must hold a licence from the Energy and Petroleum Regulatory Authority (EPRA). Ask for the licence number and check it, ask for two or three recent installations you can visit, and get the design (array layout, string sizing and single-line diagram) in writing before you pay a deposit.

## Surge and lightning protection to look for

Lightning is one of the most common causes of solar equipment failure in Kenya. The Lake Victoria basin, including much of western Kenya, has some of the most frequent thunderstorms in the world, and storms are common across the highlands in the rainy seasons. A strike does not have to hit the building: a nearby strike can send a surge through long cables into the inverter, charge controller or battery management system.

Surge protection devices (SPDs) and good earthing are a small part of the price, while the inverter is one of the most expensive parts and may take weeks to replace. A quote that leaves them out to look cheaper is a false saving. Check that the quote includes:

- **Earthing** that bonds panel frames, mounting rails and the inverter enclosure to a good earth electrode, with the **earth resistance measurement** handed over for your records. Dry, rocky or sandy ground may need extra rods.
- **SPDs in more than one place:** on the DC side between panels and inverter, rated for the array's DC voltage; on the AC side at the inverter output and main distribution board; and on data or monitoring cables, which are easily overlooked.
- **A full lightning protection system** where needed: tall or exposed buildings, hilltop sites, schools, hospitals and telecom sites in high-lightning areas, with the array placed inside its zone of protection.
- **Good wiring:** short cable runs, positive and negative DC cables run close together, DC cables kept away from lightning conductors, and proper enclosures and glands.

SPDs wear out as they absorb surges, so ask how to read their status windows after storms. Check that your insurance covers lightning damage to the solar equipment, and keep the installation and earthing records the insurer may ask for. Earthing and lightning protection must be designed by a licensed electrician or engineer to the applicable Kenyan standards.

## Maintenance and cleaning the quote should cover

Solar panels need little maintenance, but they must stay clean. In the dry seasons, typically January to March and July to October, dust from murram roads, construction, farms and cement works builds up between the rains. Panels near a quarry or busy road can lose well over 10% in a few dry weeks; panels in a clean, rainy area only a few percent.

| System | Yearly output | Value at its tariff | Value of each 5% lost |
| --- | --- | --- | --- |
| 5 kW home, DC2 at KES 28.30 | about 7,000 kWh | about KES 198,000 | about KES 9,900 a year |
| 100 kW business, CI1 day rate KES 22.09 | about 140,000 kWh | about KES 3.1 million | about KES 154,000 a year |

For a business or institution, ask for cleaning and inspection in the maintenance contract, with a schedule and a simple output report. Our [solar payback](/articles/solar-payback-period-kenya) article allows about 1% of the installed price a year for maintenance, which covers regular cleaning on most sites. The method should be:

- Clean early or late in the day, when the glass is cool; cold water on hot glass can crack it.
- Soft, clean water and a soft brush or squeegee; no abrasive cleaners, scourers or high-pressure jets, which damage the coating and can void the warranty. Do not spray junction boxes or connectors.
- Proper roof access and fall protection; nobody stands on panels.
- Each visit also checks for new shade, damaged cables or glass, frame corrosion and blocked inverter and battery vents, and removes bird droppings promptly.

Between visits, watch the inverter app: if output on a clear day falls noticeably below a similar day after the last clean, it is time.

> The yields here use Kenya's average solar resource and a typical performance ratio, without financing costs. Your roof, location, shading and the exact equipment change the figures, and a licensed engineer should review the final design.

## Make the comparison easier

- Size the system for your needs first with the free [solar calculator](/tools/solar-calculator), so every supplier quotes against the same target.
- [Solar by county](/solar) gives the monthly sun hours for your area, which change the output per kW.
- Open a project in the [Design studio](/workspace/studio) to model equipment, savings and payback side by side; see [how sizing works](/solar-sizing) or [request an assessment](/contact). Our article on [solar payback](/articles/solar-payback-period-kenya) shows how to turn the winning quote into an honest payback figure.
`,
};
