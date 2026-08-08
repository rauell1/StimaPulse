import Link from "next/link";
import {
  demoDecision,
  faqs,
  journey,
  productAreas,
  trustPoints,
  useCases,
} from "@/features/marketing/content";
import { SubscribeForm } from "@/features/newsletter/components/subscribe-form";
import { WaitlistForm } from "@/features/waitlist/components/waitlist-form";
import { LogoMark } from "@/features/brand/logo";

export default function Home() {
  return (
    <main id="top">
      <nav className="nav shell" aria-label="Primary navigation">
        <Link className="brand" href="#top" aria-label="SafariCharge home">
          <LogoMark size={28} />
          <span>SafariCharge</span>
          <small>V2.1</small>
        </Link>
        <div className="nav-links">
          <Link href="#product">Product</Link>
          <Link href="#how-it-works">How it works</Link>
          <Link href="#use-cases">Use cases</Link>
          <Link href="#faq">FAQ</Link>
        </div>
        <div className="nav-actions">
          <Link className="nav-sign-in" href="/auth/sign-in">Sign in</Link>
          <Link className="nav-cta" href="#waitlist">Join waitlist <span>→</span></Link>
        </div>
      </nav>

      <section className="hero shell">
        <div className="hero-copy">
          <p className="eyebrow"><span /> Energy decisions, made clear</p>
          <h1>
            Plan the system.<br />
            <em>Explain the decision.</em>
          </h1>
          <p className="lede">
            Plan solar, battery storage, and EV charging across Africa. Model a
            site, compare performance, and turn the result into a clear report
            or client-ready proposal.
          </p>
          <div className="hero-actions">
            <Link className="primary-button" href="#waitlist">Join the waitlist <span>→</span></Link>
            <Link className="text-link" href="#product">Explore the product <span>↓</span></Link>
          </div>
          <p className="hero-note">New registrations are paused while we prepare SafariCharge for rollout.</p>
        </div>

        <div className="decision-card" aria-label="Illustrative system decision summary with example figures">
          <div className="card-topline">
            <span><i /> Recommended system</span>
            <small>{demoDecision.label}</small>
          </div>
          <div className="system-size">
            <span>Solar + storage</span>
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
          <div className="recommendation"><span>Next best action</span><p>{demoDecision.nextBestAction}</p></div>
        </div>
      </section>

      <section id="how-it-works" className="approach shell landing-section">
        <div className="section-intro">
          <p className="eyebrow"><span /> From question to recommendation</p>
          <h2>One connected<br />planning journey.</h2>
          <p>Every input stays connected to the scenario, calculation, and decision it supports.</p>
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
          <p className="eyebrow"><span /> The complete workspace</p>
          <h2>Everything you need to move from site data to a defensible next step.</h2>
          <p>The workspace keeps planning, simulation, comparison, reporting, and explanation in one continuous context.</p>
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

      <section id="use-cases" className="use-cases shell landing-section">
        <div className="landing-heading compact">
          <p className="eyebrow"><span /> Built for real decisions</p>
          <h2>Useful before the detailed design begins.</h2>
        </div>
        <div className="use-case-grid">
          {useCases.map((item) => (
            <article key={item.title}><h3>{item.title}</h3><p>{item.text}</p></article>
          ))}
        </div>
      </section>

      <section className="trust shell landing-section">
        <div className="trust-copy">
          <p className="eyebrow"><span /> Decisions you can inspect</p>
          <h2>Results keep their assumptions attached.</h2>
          <p>SafariCharge is designed to make uncertainty visible. It supports early planning and option assessment; it does not replace a site survey, final engineering design, or local standards review.</p>
        </div>
        <ul>
          {trustPoints.map((point) => <li key={point}>{point}</li>)}
        </ul>
      </section>

      <section id="faq" className="faq shell landing-section">
        <div className="landing-heading compact">
          <p className="eyebrow"><span /> Common questions</p>
          <h2>Know what to expect before you begin.</h2>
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
          <h2>Be first in line when<br />registrations reopen.</h2>
          <p>Join the SafariCharge waitlist for rollout updates. Email only, one confirmation, and no spam.</p>
        </div>
        <WaitlistForm />
      </section>

      <section id="newsletter" className="newsletter shell" aria-label="Newsletter sign-up">
        <div className="newsletter-copy">
          <p className="eyebrow"><span /> Stay in the loop</p>
          <h2>Relevant energy insights,<br />straight to your inbox.</h2>
          <p>Occasional, useful updates on planning solar, storage, and EV charging across African markets. No noise, unsubscribe anytime.</p>
        </div>
        <SubscribeForm />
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
          <Link href="#newsletter">Newsletter</Link>
        </nav>
        <p>Planning support for solar, storage, and EV infrastructure across Africa.</p>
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
