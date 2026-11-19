import { ARTICLES } from "@/features/marketing/articles";
import { PRO_CHECKOUT_URL, PRO_PRICE_KES } from "@/features/marketing/offer";
import { publicAppOrigin } from "@/lib/config/public-origin";

function buildBody(): string {
  const base = publicAppOrigin();
  const u = (path: string) => `${base}${path}`;
  return `# StimaPulse

> Simple, clear energy decisions for businesses in Kenya. StimaPulse turns an
> electricity bill into the solar, battery backup or EV charging system a
> business needs, with cost, savings and payback against reviewed KPLC tariffs,
> then helps it compare supplier quotes on the same basis. The calculator and
> the Free workspace plan are free; Pro costs KES ${PRO_PRICE_KES} a month per
> organization while StimaPulse is in testing.
>
> Official website: ${base}/
> Full technical documentation and datasets for LLM ingestion are available at:
> [llms-full.txt](${u("/llms-full.txt")})

## Pricing
- [Free Plan](${u("/pricing")}) (KES 0): the public solar calculator with no account, plus a workspace with saved projects, web reports and data exports
- [Pro Plan](${u("/pricing")}) (KES ${PRO_PRICE_KES} a month per organization, testing price): Word and PDF reports, supplier quote requests and comparison, custom tariffs, finance tools and higher limits
- Pay for one month of Pro by M-Pesa at ${PRO_CHECKOUT_URL}; each payment covers one month with no automatic renewal, and new customers get a private invitation by email

## Guides
- [Guides Index](${u("/guides")}): Index of solar, storage and EV charging guides
- [Solar and EV Calculator](${u("/tools/solar-calculator")}): Free interactive solar, battery and EV charging calculator for Kenya, from a KPLC bill to array size, inverter, battery, savings and payback
- [Solar by County](${u("/solar")}): Solar by county for all 47 Kenyan counties; each ${u("/solar/<county>")} page (e.g. ${u("/solar/nairobi")}, ${u("/solar/mombasa")}, ${u("/solar/turkana")}) gives NASA POWER monthly solar resource for the county town, example system output, climate-specific design points and a calculator
- [Solar PV & Battery Sizing](${u("/solar-sizing")}): Solar PV, inverter and battery sizing from real load and site solar data (Kenya)
- [Battery Backup & Storage](${u("/battery-storage")}): Battery backup sizing, usable capacity, backup hours, recharge and generator integration
- [EV Charging Infrastructure](${u("/ev-charging")}): EV charging planning for fleets, buses and motorcycles, charger types, OCPP, KPLC e-mobility tariff
- [Commercial & Industrial Solar](${u("/commercial-solar")}): Commercial and industrial solar, demand charges, time-of-use, payback, supplier comparison
- [Solar Water Pumping](${u("/solar-water-pumping")}): Solar borehole pump sizing, total dynamic head, tank vs battery storage, cost per cubic metre
- [Kenya Electricity Tariffs](${u("/kenya-electricity-tariffs")}): Reviewed Kenya Power (KPLC) tariff rates by customer class, with sources and review dates

## Articles
- [Articles Index](${u("/articles")}): Index of ${ARTICLES.length} technical planning articles (RSS: ${u("/articles/feed.xml")})
${ARTICLES.map(article => `- [${article.title}](${u(`/articles/${article.slug}`)}): ${article.description}`).join("\n")}

## Public pages
- [Home](${u("/")}): Product overview and the free business calculator
- [How It Works](${u("/how-it-works")}): Steps from a bill to an estimate, a saved plan, a report and supplier quotes
- [Pricing](${u("/pricing")}): Free and Pro plans, prices and what each includes
- [Solutions](${u("/solutions")}): Guidance by business type (shops and offices, hotels, factories, farms, schools and clinics, fleets)
- [Schools Solution](${u("/solutions/schools")}): School decision pack, engagement path, supplier requirements, and engineering review boundary
- [Deliverables](${u("/deliverables")}): What a business gets at each step, and which parts are free
- [Methodology](${u("/methodology")}): Inputs, versioned calculations, scenarios, uncertainty, validation gates
- [Trust & Security](${u("/trust")}): Security, privacy, evidence, availability, operations, disclosed gaps
- [Company](${u("/company")}): About StimaPulse, its purpose and who runs it
- [Contact](${u("/contact")}): Talk to us about workspace access, Pro or supplier quotes (hello@stimapulse.com, support@stimapulse.com)
- [Privacy Notice](${u("/privacy")}): Privacy notice
- [Terms of Service](${u("/terms")}): Terms of service
- [Cookie Policy](${u("/cookie-policy")}): Cookie and browser-storage policy

## Product facts
- Browser previews are non-authoritative planning aids.
- Persisted server runs are authoritative and versioned; reports cite the engine version.
- Regional values (tariffs, solar resource, equipment prices) are supplied as data, never assumed by the calculation engine.
- Unavailable forecasts, telemetry, and external services are reported as unavailable rather than substituted with invented values.
- StimaPulse is planning software. Site surveys, protection studies, stamped designs, installation, and commissioning remain the responsibility of licensed professionals.
`;
}

export function GET() {
  return new Response(buildBody(), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
