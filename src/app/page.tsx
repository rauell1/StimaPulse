import Link from "next/link";
import {
  countries,
  demoDecision,
  faqs,
  journey,
  problemPoints,
  productAreas,
  sampleReport,
  trustPoints,
  useCases,
} from "@/features/marketing/content";
import { WaitlistForm } from "@/features/waitlist/components/waitlist-form";
import { SiteNav } from "@/features/marketing/components/site-nav";
import { EstimatorWidget } from "@/features/marketing/components/estimator-widget";
import { LogoMark } from "@/features/brand/logo";

export default function Home() {
  return (
    <main id="top">
      <SiteNav />

      <section className="hero shell">
        <div className="hero-copy">
          <p className="eyebrow"><span /> Clear energy decisions for your business</p>
          <h1>
            Know what solar<br />
            <em>will actually save you.</em>
          </h1>
          <p className="lede">
            Get a clear picture of what solar, battery backup, and EV charging
            would cost and save for your business in Africa, with honest numbers
            you can take to a contractor or a bank.
          </p>
          <EstimatorWidget />
          <p className="hero-note">Free to use. New registrations are paused. Join the waitlist and we&apos;ll let you know when you can sign up.</p>
          <p className="hero-countries">
            {countries.join(", ")}, and more.
          </p>
        </div>

        <div className="decision-card" aria-label="Illustrative system decision summary with example figures">
          <div className="card-topline">
            <span><i /> Recommended system</span>
            <small>{demoDecision.label}</small>
          </div>
          <div className="system-size">
            <span>Solar panels + battery storage</span>
            <strong>{demoDecision.solarKwp} <small>kWp</small> <b>+</b> {demoDecision.storageKwh} <small>kWh</small></strong>
          </div>
          <div className="energy-curve" aria-hidden="true">
            <svg viewBox="0 0 520 180" preserveAspectRatio="none">
              <defs>
                <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#d9f95f" stopOpacity=".4" />
                  <stop offset="1" stopColor="#d9f95f" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path className="area" d="M0 160 C55 160 65 145 105 138 C145 128 165 72 215 48 C270 20 315 50 350 89 C390 132 430 145 520 150 L520 180 L0 180Z" />
              <path className="solar-line" d="M0 160 C55 160 65 145 105 138 C145 128 165 72 215 48 C270 20 315 50 350 89 C390 132 430 145 520 150" />
              <path className="load-line" d="M0 130 C70 125 92 118 142 122 C208 128 240 115 292 119 C355 124 395 83 438 93 C473 100 492 112 520 106" />
            </svg>
            <span className="curve-label solar-label">Solar</span>
            <span className="curve-label load-label">Demand</span>
          </div>
          <div className="decision-stats">
            {demoDecision.stats.map((stat) => (
              <div key={stat.name}><span>{stat.name}</span><strong>{stat.value}</strong></div>
            ))}
          </div>
          <div className="recommendation"><span>What this means for you</span><p>{demoDecision.nextBestAction}</p></div>
        </div>
      </section>

      <section className="problem shell landing-section">
        <div className="problem-intro">
          <p className="eyebrow"><span /> The energy problem no one talks about</p>
          <h2>You&apos;re probably overpaying.<br />The question is by how much.</h2>
          <p>Businesses across Africa spend 15 to 25% of operating costs keeping the lights on. Most have no independent way to know how much of that bill is avoidable, or what solar and storage would realistically change.</p>
        </div>
        <div className="problem-cards">
          {problemPoints.map((point) => (
            <article key={point.title}>
              <h3>{point.title}</h3>
              <p>{point.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="use-cases" className="use-cases shell landing-section">
        <div className="landing-heading compact">
          <p className="eyebrow"><span /> Built for the people making the decision</p>
          <h2>Useful well before you sign anything.</h2>
        </div>
        <div className="use-case-grid">
          {useCases.map((item) => (
            <article key={item.title}><h3>{item.title}</h3><p>{item.text}</p></article>
          ))}
        </div>
      </section>

      <section id="how-it-works" className="approach shell landing-section">
        <div className="section-intro">
          <p className="eyebrow"><span /> From question to clarity</p>
          <h2>Your energy project,<br />step by step.</h2>
          <p>Answer straightforward questions and get a clear picture of your options, costs, and next steps. No engineering background needed.</p>
        </div>
        <ol className="flow-list">
          {journey.map((item) => (
            <li key={item.index}>
              <span>{item.index}</span>
              <div><h3>{item.title}</h3><p>{item.text}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section id="product" className="product-tour shell landing-section">
        <div className="landing-heading">
          <p className="eyebrow"><span /> What SafariCharge gives you</p>
          <h2>Five steps. One clear picture.</h2>
          <p>Describe your site, see your options, compare the numbers, and walk away with a report you can act on.</p>
        </div>
        <div className="product-grid">
          {productAreas.map((area, index) => (
            <article key={area.label} className={index === 0 ? "featured" : undefined}>
              <span>{area.label}</span>
              <h3>{area.title}</h3>
              <p>{area.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="sample-report shell landing-section">
        <div className="landing-heading compact">
          <p className="eyebrow"><span /> What your report looks like</p>
          <h2>See a real result before you start.</h2>
          <p>An illustrative report for a hotel in Kenya. Your report is based on your actual location, usage, and goals.</p>
        </div>
        <div className="landing-report" aria-label="Illustrative sample report for Halisi Hotel, Naivasha, Kenya">
          <div className="landing-report-top">
            <div className="landing-report-identity">
              <span className="landing-report-label">{sampleReport.label}</span>
              <h3>{sampleReport.business}</h3>
              <p>{sampleReport.location}</p>
            </div>
            <div className="landing-report-system">
              <span>Recommended system</span>
              <strong>
                {sampleReport.system.solarKwp} <small>kWp solar</small>
                {" + "}
                {sampleReport.system.storageKwh} <small>kWh storage</small>
              </strong>
            </div>
          </div>
          <div className="landing-report-metrics">
            {sampleReport.metrics.map((m) => (
              <div key={m.name}>
                <span>{m.name}</span>
                <strong>{m.value}</strong>
              </div>
            ))}
          </div>
          <div className="landing-report-body">
            <div className="landing-report-assumptions">
              <p>Assumptions used in this report</p>
              <ul>
                {sampleReport.assumptions.map((a) => <li key={a}>{a}</li>)}
              </ul>
            </div>
            <div className="landing-report-reco">
              <span>Recommendation</span>
              <p>{sampleReport.recommendation}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="trust shell landing-section">
        <div className="trust-copy">
          <p className="eyebrow"><span /> Numbers you can trust and explain</p>
          <h2>Clear results, honest about what they&apos;re based on.</h2>
          <p>SafariCharge shows you its working. Every result comes with the assumptions behind it, so you can share the numbers with confidence and know what questions to ask.</p>
        </div>
        <ul>
          {trustPoints.map((point) => <li key={point}>{point}</li>)}
        </ul>
      </section>

      <section id="faq" className="faq shell landing-section">
        <div className="landing-heading compact">
          <p className="eyebrow"><span /> Common questions</p>
          <h2>Plain answers before you get started.</h2>
        </div>
        <div className="faq-list">
          {faqs.map((faq) => (
            <details key={faq.question}>
              <summary>{faq.question}</summary>
              <p>{faq.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section id="waitlist" className="newsletter waitlist-section shell" aria-label="Early-access waitlist">
        <div>
          <p className="eyebrow"><span /> Early access</p>
          <h2>Be first to know when<br />we open registrations.</h2>
          <p>Leave your email and we&apos;ll let you know as soon as SafariCharge is ready. One email, no spam.</p>
        </div>
        <WaitlistForm />
      </section>

      <footer className="site-footer shell">
        <Link className="brand" href="#top" aria-label="SafariCharge home">
          <LogoMark size={25} />
          <span>SafariCharge</span>
        </Link>
        <nav aria-label="Footer navigation">
          <Link href="/auth/sign-in">Sign in</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/cookie-policy">Cookie policy</Link>
        </nav>
        <p>Helping businesses across Africa understand their solar, storage, and EV charging options.</p>
      </footer>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "SoftwareApplication",
                name: "SafariCharge V2.1",
                applicationCategory: "BusinessApplication",
                operatingSystem: "Web Browser",
                description: "Plan solar, battery storage, and EV charging across Africa, compare performance, and create clear reports and proposals.",
                url: "https://energymonitoringdashboard.vercel.app",
                offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
              },
              {
                "@type": "Organization",
                name: "SafariCharge",
                url: "https://energymonitoringdashboard.vercel.app",
                logo: "https://energymonitoringdashboard.vercel.app/icon.png",
              },
            ],
          }),
        }}
      />
    </main>
  );
}
