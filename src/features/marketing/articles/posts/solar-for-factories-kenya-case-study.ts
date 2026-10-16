import type { Article } from "../types";

export const solarForFactoriesKenyaCaseStudy: Article = {
  slug: "solar-for-factories-kenya-case-study",
  title: "Solar for a Kenyan factory: a worked case study from bill to business case",
  description: "A factory on the CI1 tariff using 60,000 kWh a month can fix its power factor, add a 250 kW solar array and trim demand peaks. Together they save over KES 7 million a year. Here is the case, step by step.",
  published: "2026-10-16",
  tags: ["Commercial solar", "Demand charges", "Factories", "Kenya"],
  body: `
Factories are where solar business cases in Kenya are largest, but also where a quick calculation goes wrong most easily. The bill has three parts that behave differently: energy, demand and power factor. This case study walks through a typical medium factory step by step, using the reviewed KPLC CI1 tariff.

## The factory

| | |
| --- | --- |
| Tariff | Commercial CI1, 415 V |
| Energy use | about 60,000 kWh a month |
| Share used in daylight | about 70% |
| Operating days | six days a week |
| Maximum demand | 250 kVA |
| Power factor | 0.85 |

The daytime all-in rate is about KES 22.09 per kWh, the night rate about KES 13.96, and the demand charge KES 1,100 per kVA of maximum demand each month. See [what a KPLC unit really costs](/articles/kplc-bill-cost-per-kwh-october-2026) for the breakdown.

## Step 1: fix the power factor

At a power factor of 0.85, a 250 kVA peak is about 212 kW of real power. Correcting the power factor to 0.95 with a capacitor bank brings the same load down to about 224 kVA.

> Saving: about 26 kVA x KES 1,100 = about **KES 29,000 a month**, or about KES 347,000 a year

This is usually the cheapest kVA a factory can buy, and it should come before any solar. Our [demand charges](/articles/kplc-demand-charges-ci-customers) article explains why.

## Step 2: size solar for the daytime base load

About 1,380 kWh of the factory's daily use falls in daylight. To keep almost every solar unit used on site, size the array below that, around the load that runs through every working day. A **250 kW array** (about 400 panels of 620 W) produces about 349,000 kWh a year.

On working days the factory uses all of it. On the rest day, when daytime load is low, most of that day's output has nowhere to go without an export arrangement, so plan on using about six days in seven:

| | |
| --- | --- |
| Solar produced per year | about 349,000 kWh |
| Used on site (six days in seven) | about 299,000 kWh |
| Energy savings at the CI1 day rate | about **KES 6.6 million a year** |

## Step 3: trim the peaks that solar misses

Solar rarely lowers the demand charge on its own, because the monthly peak often happens at shift start or on a cloudy afternoon. A battery that supplies about 40 kW during the factory's peak moments could cut maximum demand by about 40 kVA:

> Saving: 40 kVA x KES 1,100 = **KES 44,000 a month**, about KES 528,000 a year

This needs a controller that catches every peak, since one miss sets the charge for that month. Staggering large motor starts can achieve part of this for free.

## Step 4: shift what solar cannot cover

Processes that do not need daytime staff, such as batch mixing, pumping to storage or pre-cooling, can move into the 22:00 to 06:00 window on the time-of-use tariff, where energy costs about KES 8 less per kWh. See [time-of-use load shifting](/articles/kplc-time-of-use-load-shifting).

## The business case

| Measure | Yearly saving (about) |
| --- | --- |
| Power factor correction | KES 347,000 |
| 250 kW solar array | KES 6,600,000 |
| Battery peak trimming | KES 528,000 |
| **Total** | **about KES 7.5 million** |

For the solar alone, at an example installed price of KES 75,000 per kW (KES 18.75 million) and 1% of that a year for maintenance, the payback is about **three years**. Our [solar payback](/articles/solar-payback-period-kenya) article explains how to make the figure honest, including panel ageing and inverter replacement, and [comparing quotes](/articles/compare-solar-quotes-kenya) shows how to check supplier prices.

## Before committing

1. Get twelve months of bills, with maximum demand and power factor for each month.
2. Log the load for at least two weeks, or get interval data from Kenya Power, to see when peaks happen.
3. Check the roof structure and space: a 250 kW array needs roughly 1,100 m² of roof.
4. Agree the design, protection and grid connection arrangements with a licensed engineer and Kenya Power.
5. Compare financing options, including ownership, loans and power purchase agreements; see [paying for solar](/articles/solar-financing-cash-loan-ppa-kenya).

> These are planning estimates using reviewed KPLC CI1 rates, Kenya's average solar resource and an example installed price. A real factory's load profile, roof, tariff terms and equipment decide the result, and a licensed engineer must design the system.

## Build your own case

- The [commercial and industrial solar guide](/commercial-solar) explains how StimaPulse models energy, demand and levy savings separately.
- [Request an assessment](/contact) with your bills and load data for a full business case your finance team can check.
`,
};
