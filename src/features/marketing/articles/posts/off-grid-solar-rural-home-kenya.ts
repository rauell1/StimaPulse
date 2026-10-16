import type { Article } from "../types";

export const offGridSolarRuralHomeKenya: Article = {
  slug: "off-grid-solar-rural-home-kenya",
  title: "Off-grid solar for a rural home in Kenya: sizing a complete system",
  description: "A rural home with lights, a fridge, TV, Wi-Fi and a small water pump uses about 3.2 kWh a day. Running it off-grid takes about three panels, a 5 kWh battery and a 3 kW inverter. Here is how to size each part.",
  published: "2026-10-16",
  tags: ["Off-grid solar", "Homes", "Battery storage", "Kenya"],
  body: `
Many homes in rural Kenya are far from a KPLC line, or have a connection so unreliable that it barely counts. A well-sized off-grid solar system can run a modern household day and night. The key is to size it for what the home actually uses, for the nights, and for the cloudiest month of the year, not for a sunny average day.

## Step 1: list what the home uses

| Load | Power | Hours a day | Energy per day |
| --- | --- | --- | --- |
| LED lights, 8 x 9 W | 72 W | 6 | 0.43 kWh |
| Efficient fridge | about 1 kWh a day | 24 | 1.00 kWh |
| TV | 80 W | 5 | 0.40 kWh |
| Wi-Fi router | 15 W | 24 | 0.36 kWh |
| Phone and laptop charging | 60 W | 3 | 0.18 kWh |
| Small water pump | 750 W | 0.5 | 0.38 kWh |
| Security lights | 40 W | 12 | 0.48 kWh |
| **Total** | | | **about 3.2 kWh** |

Check the labels on your own appliances; the fridge is usually the biggest single load, and an efficient model makes the whole system smaller.

**Leave out heat loads.** Electric cookers, kettles, irons, electric showers and space heaters each draw 1.5 to 3 kW and would multiply the system size. Cook on LPG or an efficient stove, and see our [solar water heater](/articles/solar-water-heater-vs-electric-shower) article for hot water.

## Step 2: size the battery for the night and a cloudy day

About 2 kWh of the home's use falls after dark: lights, TV, security lights and part of the fridge and Wi-Fi. The battery must carry that every night.

An off-grid home should also keep its essentials going through a cloudy day: the fridge, some lights, security lights and Wi-Fi, about 2.3 kWh. Together that is about **4.3 kWh of usable storage**. A lithium iron phosphate (LiFePO4) battery used to 90% depth of discharge needs about **4.7 kWh nominal**, so a **5 kWh battery** fits well. Our [lithium vs lead-acid](/articles/lithium-vs-lead-acid-battery-cost-kenya) article explains why lithium is the better choice for daily cycling.

## Step 3: size the panels for July

Allowing for about 8% lost in and out of the battery, the home needs about 3.4 kWh a day from its panels. On Kenya's average sun, each kW of panels produces about 3.8 kWh a day, but in July, the weakest month on average, only about 2.7 kWh.

Sizing for July gives about 1.3 kW. Three 620 W panels (1.9 kW) cover that with margin to recharge the battery after a cloudy spell. They produce about 5 kWh a day in July and about 7 kWh in a typical month, leaving room to add a second fridge or more loads later. Check your county's monthly sun on the [solar by county](/solar) pages: many northern and eastern areas get more, and some highland areas less.

## Step 4: choose the inverter

All the loads together peak at about 1.2 kW, but the water pump and fridge draw several times their running power for a moment when they start. A **3 kW off-grid or hybrid inverter** with a good surge rating covers it and leaves room to grow. Our [inverter types](/articles/on-grid-off-grid-hybrid-inverter-kenya) article explains the options.

## The complete system

| Part | Size |
| --- | --- |
| Solar panels | 3 x 620 W (1.9 kW) |
| Battery | 5 kWh lithium (LiFePO4) |
| Inverter | 3 kW, with surge rating for the pump |
| Daily energy supplied | about 3.2 kWh |
| Backup without sun | the night plus about one day of essentials |

## Compared with a generator

Running the same 3.4 kWh a day from a small petrol or diesel generator would cost about KES 127,000 a year in fuel alone at current EPRA prices, before servicing and the noise of running it every evening. See [diesel generator vs solar hybrid](/articles/diesel-generator-vs-solar-hybrid) for the full comparison.

## Getting it right

- **Install a battery monitor** so you can see the state of charge and avoid running it flat.
- **Put essential circuits on their own board**, so a visitor's kettle cannot drain the battery overnight.
- **Protect against lightning** with proper earthing and surge protection; see our [lightning and surge protection](/articles/solar-lightning-surge-protection-kenya) guide.
- **Keep the panels clean** in the dry season; dust costs output, as our [panel cleaning](/articles/solar-panel-cleaning-dust-losses-kenya) article shows.

> These are planning estimates using typical appliance ratings and Kenya's average monthly solar resource. Your appliances, habits and location change the result, and a licensed installer must design, install and protect the system.

## Size your own home

- Enter your loads and backup hours in the free [solar calculator](/tools/solar-calculator).
- For a farm, school or clinic beyond the grid, [request an assessment](/contact).
`,
};
