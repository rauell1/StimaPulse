import type { Article } from "../types";

export const howManySolarPanelsForMyHouseKenya: Article = {
  slug: "how-many-solar-panels-for-my-house-kenya",
  title: "How many solar panels do I need for my house in Kenya?",
  description: "A home using 300 kWh a month needs about three 620 W panels to cover its daytime use, and 500 kWh about four. Here is a table by monthly use, how a battery and your roof change it, and why to cut water heating first.",
  published: "2026-10-15",
  updated: "2026-10-17",
  tags: ["Solar sizing", "Homes", "Kenya"],
  body: `
The honest answer is: enough to cover the electricity you use **while the sun is up**, plus whatever a battery will carry into the evening. Panels sized to your whole monthly bill will produce more than you can use during the day, and without a battery or an export arrangement that extra output is wasted.

## The rule of thumb

Across Kenya, each kW of panels produces about **3.8 kWh a day** on average, after losses from heat, dust, wiring and the inverter. A modern 620 W panel therefore produces about 2.4 kWh a day.

> Panels needed = daytime use per day (kWh) ÷ 2.4, rounded up

Your monthly use in kWh is printed on your KPLC bill or token receipts. Divide by 30 for a daily figure, then estimate how much of it happens in daylight.

## Panels by monthly use

This table assumes half of the home's use happens between morning and late afternoon, which is typical for a family with someone at home during the day. It uses Kenya's average monthly sun and the all-in domestic rate.

| Monthly use | Monthly bill (about) | Panels (620 W) | Array | Roof area | Savings per year |
| --- | --- | --- | --- | --- | --- |
| 100 kWh | KES 2,600 | 1 | 0.6 kW | about 3 m² | about KES 15,000 |
| 200 kWh | KES 5,700 | 2 | 1.2 kW | about 6 m² | about KES 34,000 |
| 300 kWh | KES 8,500 | 3 | 1.9 kW | about 8 m² | about KES 51,000 |
| 500 kWh | KES 14,200 | 4 | 2.5 kW | about 11 m² | about KES 83,000 |
| 800 kWh | KES 22,600 | 6 | 3.7 kW | about 17 m² | about KES 130,000 |
| 1,500 kWh | KES 42,500 | 11 | 6.8 kW | about 31 m² | about KES 243,000 |

Bills are at the all-in DC2 rate of KES 28.30 per kWh, or KES 25.79 for the 100 kWh home on DC1. Roof area allows for spacing around each panel. Most homes start with a 3 kW inverter or larger, even for one or two panels, so they can add panels later.

## If you want the evening covered too

Solar alone covers only daytime use. To use solar after dark, add a battery and more panels to fill it. For the 500 kWh home, adding a battery that carries 5 kWh into the evening raises the array to six panels (3.7 kW) and the savings to about **KES 130,000 a year**. The battery also keeps essentials running during outages; our [battery backup guide](/articles/battery-backup-kplc-outages) shows how to size it.

## Three things that change the answer

- **When you use power.** If the house is empty all day, fewer panels make sense, or a battery becomes essential. If you can run the washing machine, water pump and ironing in the middle of the day, the same panels save more.
- **Where you live.** Northern and eastern counties get noticeably more sun than the national average, and some highland areas less, especially from June to August. The [solar by county](/solar) pages give the monthly figures for your area.
- **Your tariff band.** If solar takes your grid use below 100 kWh a month, you may move to the cheaper DC1 rate, which slightly reduces the value of each unit saved.

## Cut the water heating load first

In many Kenyan homes the electric shower is the biggest single load, ahead of the fridge and the TV. A five-minute shower uses about 40 litres; warming it from about 18°C to 40°C takes about **1 kWh**.

| | Per shower | Family of five, per month |
| --- | --- | --- |
| Energy | about 1 kWh | about 153 kWh |
| Cost at the DC2 all-in rate of KES 28.30 | about KES 29 | about KES 4,300 |

In cooler highland towns the figures rise, and showers alone can push a household above 100 kWh a month, into the higher DC2 band. Moving that load before sizing panels keeps the array smaller. There are three ways to do it:

- **A solar water heater** warms water directly in a roof collector and stores it in an insulated tank, with no panels or inverter losses. If it supplies 75% of the family's hot water over a year, it saves about **KES 39,000 a year**; at an example installed price of KES 120,000 it pays back in about three years. Size the tank at roughly 40 to 50 litres per person per day; evacuated tubes cope better with cool, cloudy weather, flat plates are robust and simple; ask about an indirect system or scale filter for hard borehole water; and set the backup element to heat only in the evening if the sun has not done the job.
- **Panels and a hot water tank.** If you are installing panels anyway, a diverter can heat a tank from surplus solar. The family's 5 kWh a day of hot water takes about **1.3 kW of extra panels**, about three 620 W panels. It is simpler than roof plumbing but less efficient than a solar water heater.
- **A heat pump water heater** delivers roughly three units of heat per unit of electricity, cutting the same family's hot water to about **KES 1,450 a month**. It costs more upfront and works best in warmer areas.

For hotels, boarding schools, hostels and clinics, where hot water use is large and steady, a solar water heater is often the first energy project worth doing. These figures use typical water temperatures and shower lengths, and a qualified plumber or installer should design the system.

## A note on the cloudy months

July is Kenya's weakest solar month on average, with about 30% less output than the yearly average. A system sized for the average will cover less of the daytime load in June to August. That is usually fine for a grid-connected home, which simply buys more from KPLC in those months; an off-grid home needs to size for July instead.

> These are planning estimates using Kenya's average solar resource, a 78% performance ratio and reviewed KPLC rates. Your roof direction, shading, location and habits change the result, and a licensed installer should confirm the design.

## Work out your own number

- Enter your bill in the free [solar calculator](/tools/solar-calculator) to get panels, inverter, battery and savings for your home.
- Before you buy, read [how to compare solar quotes](/articles/compare-solar-quotes-kenya) and [how to calculate payback honestly](/articles/solar-payback-period-kenya).
`,
};
