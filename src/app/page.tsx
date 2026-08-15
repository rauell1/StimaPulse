import Link from "next/link";
import { demoDecision, faqs, journey, sampleReport, trustPoints, useCases } from "@/features/marketing/content";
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
            Tell us where you are and what you spend on energy. SafariCharge
            turns that into a simple estimate of your costs, savings, and next
            steps. You do not need any engineering knowledge.
          </p>
          <EstimatorWidget />
          <p className="hero-note">Free to use. New accounts are currently paused, so join the waitlist for access.</p>
        </div>

        <div className="decision-card" aria-label="Illustrative system decision summary with example figures">
          <div className="card-topline">
            <span><i /> Example result</span>
            <small>{demoDecision.label}</small>
          </div>
          <div className="system-size">
            <span>A solar and battery plan for one business</span>
            <strong>Clear savings</strong>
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
            <span className="curve-label load-label">Energy used</span>
          </div>
          <div className="decision-stats">
            {demoDecision.stats.map((stat) => (
              <div key={stat.name}><span>{stat.name}</span><strong>{stat.value}</strong></div>
            ))}
          </div>
          <div className="recommendation"><span>What this means for you</span><p>{demoDecision.nextBestAction}</p></div>
        </div>
      </section>

      <section id="use-cases" className="use-cases shell landing-section">
        <div className="landing-heading compact">
          <p className="eyebrow"><span /> Who SafariCharge helps</p>
          <h2>Make a confident energy decision.</h2>
          <p>Use SafariCharge before asking for quotes, approving a budget, or choosing a solar and battery system.</p>
        </div>
        <div className="use-case-grid">
          {useCases.map((item) => (
            <article key={item.title}><h3>{item.title}</h3><p>{item.text}</p></article>
          ))}
        </div>
      </section>

      <section id="how-it-works" className="approach shell landing-section">
        <div className="section-intro">
          <p className="eyebrow"><span /> How it works</p>
          <h2>Three simple steps.</h2>
          <p>Answer everyday questions. We handle the calculations and explain the result in plain language.</p>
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

      <section id="result" className="sample-report shell landing-section">
        <div className="landing-heading compact">
          <p className="eyebrow"><span /> What you get</p>
          <h2>One clear result you can act on.</h2>
          <p>This example shows the answer first: likely savings, a suitable plan, and the next practical step. Your result will use your own location and energy use.</p>
        </div>
        <div className="landing-report" aria-label="Illustrative sample report for Halisi Hotel, Naivasha, Kenya">
          <div className="landing-report-top">
            <div className="landing-report-identity">
              <span className="landing-report-label">{sampleReport.label}</span>
              <h3>{sampleReport.business}</h3>
              <p>{sampleReport.location}</p>
            </div>
            <div className="landing-report-system">
              <span>Suggested option</span>
              <strong>Solar + battery</strong>
              <small>{sampleReport.system.solarKwp} kW solar, {sampleReport.system.storageKwh} kWh battery for your installer</small>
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
              <p>Information used for this estimate</p>
              <ul>
                {sampleReport.assumptions.map((a) => <li key={a}>{a}</li>)}
              </ul>
            </div>
            <div className="landing-report-reco">
              <span>Your next step</span>
              <p>{sampleReport.recommendation}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="trust shell landing-section">
        <div className="trust-copy">
          <p className="eyebrow"><span /> Why you can trust the result</p>
          <h2>See where every number comes from.</h2>
          <p>SafariCharge shows the information behind each estimate. You can correct it, share it, and ask better questions before spending money.</p>
        </div>
        <ul>
          {trustPoints.map((point) => <li key={point}>{point}</li>)}
        </ul>
      </section>

      <section id="faq" className="faq shell landing-section">
        <div className="landing-heading compact">
          <p className="eyebrow"><span /> Common questions</p>
          <h2>What you need to know.</h2>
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
          <h2>Get access when<br />new accounts reopen.</h2>
          <p>Leave your email and we will let you know when you can create an account. One email, no spam.</p>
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
