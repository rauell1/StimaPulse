import { ARTICLES } from "@/features/marketing/articles";
import { PRO_CHECKOUT_URL, PRO_PRICE_KES } from "@/features/marketing/offer";

const BODY = `# StimaPulse

> Simple, clear energy decisions for businesses in Kenya. StimaPulse turns an
> electricity bill into the solar, battery backup or EV charging system a
> business needs, with cost, savings and payback against reviewed KPLC tariffs,
> then helps it compare supplier quotes on the same basis. The calculator and
> the Free workspace plan are free; Pro costs KES ${PRO_PRICE_KES} a month per
> organization while StimaPulse is in testing.
>
> Full technical documentation and datasets for LLM ingestion are available at:
> [llms-full.txt](/llms-full.txt)

## Pricing
- [Free Plan](/pricing) (KES 0): the public solar calculator with no account, plus a workspace with saved projects, web reports and data exports
- [Pro Plan](/pricing) (KES ${PRO_PRICE_KES} a month per organization, testing price): Word and PDF reports, supplier quote requests and comparison, custom tariffs, finance tools and higher limits
- Pay for one month of Pro by M-Pesa at ${PRO_CHECKOUT_URL}; each payment covers one month with no automatic renewal, and new customers get a private invitation by email

## Guides
- [Guides Index](/guides): Index of solar, storage and EV charging guides
- [Solar and EV Calculator](/tools/solar-calculator): Free interactive solar, battery and EV charging calculator for Kenya, from a KPLC bill to array size, inverter, battery, savings and payback
- [Solar by County](/solar): Solar by county for all 47 Kenyan counties; each /solar/<county> page (e.g. /solar/nairobi, /solar/mombasa, /solar/turkana) gives NASA POWER monthly solar resource for the county town, example system output, climate-specific design points and a calculator
- [Solar PV & Battery Sizing](/solar-sizing): Solar PV, inverter and battery sizing from real load and site solar data (Kenya)
- [Battery Backup & Storage](/battery-storage): Battery backup sizing, usable capacity, backup hours, recharge and generator integration
- [EV Charging Infrastructure](/ev-charging): EV charging planning for fleets, buses and motorcycles, charger types, OCPP, KPLC e-mobility tariff
- [Commercial & Industrial Solar](/commercial-solar): Commercial and industrial solar, demand charges, time-of-use, payback, supplier comparison
- [Solar Water Pumping](/solar-water-pumping): Solar borehole pump sizing, total dynamic head, tank vs battery storage, cost per cubic metre
- [Kenya Electricity Tariffs](/kenya-electricity-tariffs): Reviewed Kenya Power (KPLC) tariff rates by customer class, with sources and review dates

## Articles
- [Articles Index](/articles): Index of 15 technical planning articles (RSS: /articles/feed.xml)
${ARTICLES.map(article => `- [${article.title}](/articles/${article.slug}): ${article.description}`).join("\n")}

## Public pages
- [Home](/) : Product overview and the free business calculator
- [How It Works](/how-it-works): Steps from a bill to an estimate, a saved plan, a report and supplier quotes
- [Pricing](/pricing): Free and Pro plans, prices and what each includes
- [Solutions](/solutions): Guidance by business type (shops and offices, hotels, factories, farms, schools and clinics, fleets)
- [Schools Solution](/solutions/schools): School decision pack, engagement path, supplier requirements, and engineering review boundary
- [Deliverables](/deliverables): What a business gets at each step, and which parts are free
- [Methodology](/methodology): Inputs, versioned calculations, scenarios, uncertainty, validation gates
- [Trust & Security](/trust): Security, privacy, evidence, availability, operations, disclosed gaps
- [Company](/company): About StimaPulse, its purpose and who runs it
- [Contact](/contact): Talk to us about workspace access, Pro or supplier quotes (hello@stimapulse.com, support@stimapulse.com)
- [Privacy Notice](/privacy): Privacy notice
- [Terms of Service](/terms): Terms of service
- [Cookie Policy](/cookie-policy): Cookie and browser-storage policy

## Product facts
- Browser previews are non-authoritative planning aids.
- Persisted server runs are authoritative and versioned; reports cite the engine version.
- Regional values (tariffs, solar resource, equipment prices) are supplied as data, never assumed by the calculation engine.
- Unavailable forecasts, telemetry, and external services are reported as unavailable rather than substituted with invented values.
- StimaPulse is planning software. Site surveys, protection studies, stamped designs, installation, and commissioning remain the responsibility of licensed professionals.
`;

export function GET() {
  return new Response(BODY, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
