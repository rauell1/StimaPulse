import type { Article } from "../types";

export const solarForEvChargingKenya: Article = {
  slug: "solar-for-ev-charging-kenya",
  title: "Solar and EV charging in Kenya: cars, boda bodas, vans and bus depots",
  description: "An electric car driven 50 km a day needs about 2.3 kW of solar, a boda boda 1.4 kW and a van 6.4 kW. What each kilometre costs against petrol and diesel, and how to plan a fleet or bus depot.",
  published: "2026-10-14",
  updated: "2026-10-17",
  tags: ["EV charging", "Solar sizing", "Electric motorcycles", "Electric buses", "Fleets", "Kenya"],
  body: `
Electric cars, boda bodas, delivery vans and buses are arriving fast in Kenya, and charging them from solar is an obvious idea in a country with strong sun all year. This guide sizes the solar for each vehicle, compares the cost per kilometre with petrol and diesel, and then covers what changes when you charge a whole fleet at a depot.

## The method, once

Every vehicle below is sized the same way:

1. **Daily charging energy** = distance per day x consumption, plus about 10% lost in the charger and battery.
2. **Solar output**: Kenya receives about 4.9 peak sun hours a day on average. After losses from heat, dust, wiring and the inverter (a performance ratio of 0.78), each kilowatt of panels produces about **3.83 kWh a day**, falling to about 2.70 in July, the weakest month.
3. **Solar needed** = daily charging energy ÷ 3.83, rounded up to whole 620 W panels.
4. **Grid cost avoided** = daily charging energy x 30 days x the all-in rate you would otherwise pay. All-in rates include the fuel cost charge, levies and VAT; our breakdown of [what a KPLC unit really costs](/articles/kplc-bill-cost-per-kwh-october-2026) shows where they come from.

Real consumption depends on the model, load, speed and terrain, so use your vehicle's figure if you have it.

| Vehicle | Typical use | Consumption | Charging energy per day | Solar needed | Panels (620 W) | Grid cost avoided per month |
| --- | --- | --- | --- | --- | --- | --- |
| Electric car | 50 km a day | 16 kWh per 100 km | 8.9 kWh | 2.3 kW | 4 | about KES 7,500 at DC2 |
| Electric boda boda | 120 km a day | 4 kWh per 100 km | 5.3 kWh | 1.4 kW | 3 | about KES 4,500 at DC2 |
| Electric delivery van | 100 km a day | 22 kWh per 100 km | 24.4 kWh | 6.4 kW | 11 | about KES 18,500 at the e-mobility day rate |

The rates used are KES 28.30 per kWh for a domestic DC2 connection and KES 25.19 for the KPLC e-mobility daytime rate. The e-mobility night rate (22:00 to 06:00) is about KES 15.51 per kWh.

## The catch: the sun has to be up when the vehicle is plugged in

Solar charging works best when vehicles charge during the day: at a depot between shifts, at the workplace, or at a boda stage or swap station. A vehicle that only charges overnight cannot use solar directly. It needs a battery to store the daytime energy, which adds cost and losses, and storing solar for overnight charging is often dearer than simply buying grid power at the KES 15.51 night rate. Daytime solar replacing the KES 25.19 to 28.30 daytime rate is where the savings are largest. If you are weighing storage anyway, see [lithium vs lead-acid battery costs](/articles/lithium-vs-lead-acid-battery-cost-kenya).

## Electric cars

A car is the vehicle most often charged at home overnight, which is the worst fit for solar. The 2.3 kW system works when the car sits at home or at a workplace with panels during the day, for example a car used for school runs and short trips, or one charged at the office.

Plan for the cloudy months. In July the four-panel system produces about 6.7 kWh a day, short of the 8.9 kWh needed. Either add a panel or two, or accept some grid charging in June to August and the long rains. If the car is part of a wider home system, [how many solar panels your house needs](/articles/how-many-solar-panels-for-my-house-kenya) shows how to add the load.

## Electric boda bodas: cost per km against petrol

Boda bodas move a large share of Kenya's people and parcels, and fuel is the biggest daily cost for most riders. The fair comparison is **cost per kilometre**, because that is how a rider earns, and it has to include the battery, which wears out with use.

**Petrol.** A typical 125 to 150 cc boda covers about 40 km on a litre. At KES 226.96 a litre, EPRA's maximum Nairobi super petrol price for 15 October to 14 November 2026, that is about **KES 5.70 per km**, or about KES 680 a day for a rider doing 120 km.

**Electricity.** At 4 kWh per 100 km plus 10% losses, an electric motorcycle needs about **0.044 kWh from the socket per km**:

| Where it is charged | All-in rate per kWh | Energy cost per km | Energy cost for 120 km |
| --- | --- | --- | --- |
| Home socket, domestic DC2 | KES 28.30 | KES 1.25 | KES 149 |
| E-mobility tariff, daytime | KES 25.19 | KES 1.11 | KES 133 |
| E-mobility tariff, night | KES 15.51 | KES 0.68 | KES 82 |
| Solar at the stage or depot | about KES 3.50 over its life | about KES 0.15 | about KES 18 |

**The battery.** Spread the battery's price over the kilometres it will deliver: battery price ÷ (cycle life x km per full charge). A KES 150,000 battery rated for 2,000 cycles and giving 80 km per charge delivers about 160,000 km, which adds about **KES 0.94 per km**. Use the real price, cycle rating and range from the seller; this is where cheap and good batteries differ most.

| | Petrol | Electric, home charging | Electric, e-mobility night | Electric, solar |
| --- | --- | --- | --- | --- |
| Energy per km | KES 5.70 | KES 1.25 | KES 0.68 | KES 0.15 |
| Battery wear per km (example) | none | KES 0.94 | KES 0.94 | KES 0.94 |
| Total per km | KES 5.70 | about KES 2.20 | about KES 1.60 | about KES 1.10 |
| Daily cost at 120 km | about KES 680 | about KES 260 | about KES 195 | about KES 130 |

Even after the battery, an electric boda costs less than half as much per kilometre as petrol on home charging, and about a fifth on solar. Over 26 working days a month, the home-charging rider keeps about KES 10,900 more than on petrol, and there are no oil changes, spark plugs or clutch plates to pay for.

**Swapping or charging?** Battery swapping avoids waiting, and the rider never owns the battery, so its wear is built into the swap price. Owning and charging is usually cheaper per km, but takes several hours and leaves the rider with the replacement cost. Turn a swap subscription into a cost per km (monthly price ÷ km ridden) and set it against the "total per km" row. Station operators can buy power on a flat KPLC e-mobility station rate, about KES 26.40 per kWh all-in, but riders pay the operator's own price, which adds the station cost and a margin.

Solar suits bodas well because a swap station can charge spare batteries while riders are on the road. Three panels cover one rider's 120 km day; a station serving many riders scales with the number of batteries charged during daylight.

## Electric delivery vans

Vans usually return to a yard between rounds, which makes them a good daytime solar load. The 6.4 kW, 11-panel system replaces about KES 18,500 a month at the e-mobility day rate per van. Several vans quickly need a commercial-scale array, and once you are charging a fleet the questions change from panels to power supply, covered next. For the business case of a larger roof system, see [solar for businesses and institutions](/articles/solar-for-businesses-and-institutions-kenya).

## Fleet and bus depot charging

Electric buses and matatus are moving from pilots to fleets. The same energy method applies, but at a scale where the tariff, the timing and the connection matter more than the panels.

**Energy per bus.** A full-size electric bus uses roughly 1.1 kWh per km. With 10% charging losses, a bus covering 200 km a day needs about **244 kWh** from the depot, or 1.22 kWh per km. Smaller electric matatus use less in proportion; use the manufacturer's figure for your route and load.

| | Diesel bus | Electric bus, night charging | Electric bus, day charging |
| --- | --- | --- | --- |
| Energy per km | 0.35 litres (example) | 1.22 kWh | 1.22 kWh |
| Price | KES 227.76 a litre | KES 15.51 per kWh | KES 25.19 per kWh |
| Energy cost per km | about KES 80 | about KES 19 | about KES 31 |
| Energy cost per day at 200 km | about KES 15,900 | about KES 3,800 | about KES 6,200 |

Diesel is at EPRA's maximum Nairobi price for the same period. With night charging, one bus saves about **KES 12,000 a day** in energy, about KES 3.8 million a year over 312 working days. Battery leasing, maintenance and financing change the full picture, but energy is usually the largest running cost.

### Use the e-mobility tariff and avoid demand charges

The KPLC e-mobility tariff charges about 40% less between 22:00 and 06:00, and a dedicated e-mobility connection carries no demand charge on the reviewed tariff. That matters: if the chargers instead share the depot's commercial or industrial connection, unmanaged charging sets the month's maximum demand. On CI1, every kVA of maximum demand costs KES 1,100 a month before VAT, so each extra 100 kVA of charging peak adds about KES 110,000 a month. Our guide to [KPLC demand charges](/articles/kplc-demand-charges-ci-customers) explains how that charge is set, and [time-of-use load shifting](/articles/kplc-time-of-use-load-shifting) covers moving load into the cheap night hours.

### Size the depot supply

- **244 kWh over 8 night hours** averages about 31 kW per bus.
- A depot of 10 buses therefore needs roughly **300 to 400 kW** of charging and supply capacity, depending on how charging is scheduled.
- **Smart charging** that staggers start times keeps the peak down, and the connection and transformer size with it.
- Daytime top-up between peak runs costs more per kWh, but can reduce the battery size a route needs.

A depot of several hundred kW usually needs a dedicated transformer and connection from Kenya Power. Apply early: the connection, its capacity and any upgrade works often take longer than buying the buses. Leave space in the layout for growth.

### Where solar fits at a depot

Buses charge mostly at night, so depot solar usually serves the daytime loads (workshop, offices, wash bay), daytime top-up charging and any vans or bodas charged during the day. Covering one bus's 244 kWh from solar would take about 64 kW of panels, and that energy arrives while the bus is on the road; storing it in batteries for overnight charging rarely beats the night rate.

> These are planning estimates using typical consumption, an example diesel consumption and battery price, current EPRA prices and reviewed KPLC rates. Vehicle models, routes, loads and the final connection design change the figures; an engineer and Kenya Power must confirm any depot supply.

## Check your own numbers

- The free [solar calculator](/tools/solar-calculator) adds EV charging to a home, stage or depot load, for cars, boda bodas, vans and buses, and shows the panel count and savings.
- [Solar by county](/solar) gives the monthly sun hours for your area, which can be noticeably higher in the north and east than the national average.
- [EV charging infrastructure](/ev-charging) covers charger types, depot and swap station design, scheduling and the e-mobility tariff.
- For a fleet transition plan with charging schedules and supply sizing, [request an assessment](/contact).
`,
};
