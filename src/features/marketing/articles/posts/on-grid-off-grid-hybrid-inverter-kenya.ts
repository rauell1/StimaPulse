import type { Article } from "../types";

export const onGridOffGridHybridInverterKenya: Article = {
  slug: "on-grid-off-grid-hybrid-inverter-kenya",
  title: "On-grid, off-grid or hybrid solar: which inverter does a Kenyan site need?",
  description: "An on-grid solar system switches off during a KPLC outage. Off-grid systems run without the grid, and hybrids do both. Here is how each works, who it suits, how to size the inverter, and a full off-grid home example.",
  published: "2026-10-15",
  updated: "2026-10-17",
  tags: ["Inverters", "Solar sizing", "Battery storage", "Kenya"],
  body: `
The inverter is the heart of a solar system. It turns the panels' direct current into the alternating current your sockets use, and its type decides what happens when the grid goes off. Choosing the wrong type is one of the most common and costly mistakes in Kenyan solar.

## On-grid (grid-tie) inverters

An on-grid inverter runs alongside the KPLC supply. Solar power is used first, and the grid supplies the rest.

- **No battery,** so it is the cheapest way to cut a daytime bill.
- **It switches off during a KPLC outage.** This is a safety requirement: an inverter must not feed power into lines that technicians may be working on. Many buyers are surprised to find their new solar system dark during a blackout.
- **Best for** offices, shops, factories and schools where most use is in daylight and outages are rare or covered by a generator.

## Off-grid inverters

An off-grid system has no grid connection. Panels charge a battery, and the inverter supplies the site from the battery and the panels.

- **Works anywhere,** including sites far from KPLC lines.
- **Needs a battery sized for the night** and an array sized for the cloudy months, often with a generator for backup.
- **Best for** rural homes, farms, lodges, clinics and telecom sites without a grid connection. See our [diesel generator vs solar hybrid](/articles/diesel-generator-vs-solar-hybrid) article for an off-grid business example.

## Hybrid inverters

A hybrid inverter combines both: it uses solar first, stores surplus in a battery, draws on the grid when needed, and keeps essential circuits running during an outage.

- **Backup during outages,** switching over automatically, usually within a fraction of a second.
- **Flexible:** it can start with a small battery and add more later, and can charge the battery from the grid at cheaper night rates if that ever makes sense.
- **Best for** homes and businesses with frequent outages, or that want to use solar in the evening.

## Side by side

| | On-grid | Off-grid | Hybrid |
| --- | --- | --- | --- |
| Needs a KPLC connection | Yes | No | Optional, usually yes |
| Battery | None | Essential | Optional to large |
| Works during a KPLC outage | No | Not affected | Yes, on backed-up circuits |
| Relative cost | Lowest | Highest per kWh | Middle to high |
| Typical use | Daytime bill savings | Sites without grid | Savings plus backup |

## Sizing the inverter

Three checks decide the size:

1. **The array.** Inverters are usually paired with an array up to about 25% larger than their rating, because panels rarely produce their full rating in real conditions. A 5 kW inverter suits up to about 6.2 kW of panels (ten 620 W panels).
2. **The load it must run.** For a hybrid or off-grid inverter, the continuous rating should be at least 25% above the essential load it carries during an outage or at night.
3. **Starting surges.** Fridges, freezers and pumps draw several times their running power for a moment at start-up. Check the inverter's surge rating against the largest motor.

Common sizes are 3, 5, 6, 8 and 10 kW for homes and small businesses, and 15 kW and above, often three-phase, for larger sites.

## Sizing a fully off-grid rural home

An off-grid system must be sized for what the home actually uses, for the nights, and for the cloudiest month, not for a sunny average day. Take a rural home with LED lights, an efficient fridge, TV, Wi-Fi, phone and laptop charging, a small 750 W water pump and security lights:

| Load | Energy per day |
| --- | --- |
| LED lights, 8 x 9 W for 6 hours | 0.43 kWh |
| Efficient fridge | 1.00 kWh |
| TV, 80 W for 5 hours | 0.40 kWh |
| Wi-Fi router, 15 W all day | 0.36 kWh |
| Phone and laptop charging | 0.18 kWh |
| Water pump, 750 W for 30 minutes | 0.38 kWh |
| Security lights, 40 W for 12 hours | 0.48 kWh |
| **Total** | **about 3.2 kWh** |

**Leave out heat loads.** Cookers, kettles, irons, electric showers and heaters each draw 1.5 to 3 kW and would multiply the system size; cook on LPG or an efficient stove and heat water with a solar water heater.

1. **Battery.** About 2 kWh falls after dark, and the essentials (fridge, some lights, security lights, Wi-Fi) need about 2.3 kWh to get through a cloudy day: about 4.3 kWh usable. A LiFePO4 battery used to 90% needs about 4.7 kWh nominal, so a **5 kWh battery** fits. See [lithium vs lead-acid](/articles/lithium-vs-lead-acid-battery-cost-kenya) for why lithium suits daily cycling.
2. **Panels.** Allowing about 8% battery losses, the home needs about 3.4 kWh a day from its panels. Each kW gives about 3.8 kWh a day on average but only about 2.7 kWh in July, so sizing for July gives about 1.3 kW. **Three 620 W panels (1.9 kW)** cover that with margin, producing about 5 kWh a day in July and 7 kWh in a typical month. Check your area on the [solar by county](/solar) pages.
3. **Inverter.** Loads peak at about 1.2 kW, but the pump and fridge surge at start-up, so a **3 kW off-grid or hybrid inverter** with a good surge rating covers it and leaves room to grow.

The same 3.4 kWh a day from a small generator would cost about KES 127,000 a year in fuel alone at current EPRA prices. Install a battery monitor, and put essential circuits on their own board so a visitor's kettle cannot drain the battery overnight.

## Questions to ask the installer

- What happens to each circuit when KPLC power goes off?
- Is the inverter set so it does not export power to the grid, unless an export arrangement with Kenya Power is in place?
- Can I add batteries or panels later, and up to what size?
- Who handles warranty claims, and how long does a replacement take?

> These are general planning notes. The right inverter depends on your loads, connection, outage pattern and budget, and a licensed installer must design, configure and commission the system.

## Choose with your numbers

- The free [solar calculator](/tools/solar-calculator) suggests an inverter size from your array and essential load.
- [Battery backup for KPLC outages](/articles/battery-backup-kplc-outages) and [lithium vs lead-acid batteries](/articles/lithium-vs-lead-acid-battery-cost-kenya) cover the battery side.
- See [how sizing works](/solar-sizing) for how StimaPulse checks inverter, panel and battery compatibility.
`,
};
