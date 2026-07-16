const outcomes = [
  { value: "3", label: "clear steps", detail: "Site → System → Decision" },
  { value: "1", label: "shared model", detail: "One source of engineering truth" },
  { value: "0", label: "vendor lock-in", detail: "Useful before cloud setup" },
];

const flow = [
  { index: "01", title: "Describe the site", text: "Location, demand, utility tariff, and resilience needs." },
  { index: "02", title: "Shape the system", text: "PV, storage, inverter, generator, and charging assets." },
  { index: "03", title: "Make the decision", text: "Compare cost, coverage, resilience, and return." },
];

function Mark() {
  return (
    <span className="mark" aria-hidden="true">
      <i />
      <i />
    </span>
  );
}

export default function Home() {
  return (
    <main>
      <nav className="nav shell" aria-label="Primary navigation">
        <a className="brand" href="#top" aria-label="SafariCharge home">
          <Mark />
          <span>SafariCharge</span>
          <small>V2</small>
        </a>
        <div className="nav-links">
          <a href="#approach">Approach</a>
          <a href="#architecture">Architecture</a>
          <a className="nav-cta" href="/workspace">Open workspace <span>↗</span></a>
        </div>
      </nav>

      <section id="top" className="hero shell">
        <div className="hero-copy">
          <p className="eyebrow"><span /> Energy decisions, made clear</p>
          <h1>
            Design the system.<br />
            <em>See the decision.</em>
          </h1>
          <p className="lede">
            A calmer way to plan solar, storage, and EV infrastructure across Africa—without
            burying the engineering beneath the interface.
          </p>
          <div className="hero-actions">
            <a className="primary-button" href="/workspace">Start a project <span>→</span></a>
            <a className="text-link" href="#approach">See how it works <span>↓</span></a>
          </div>
        </div>

        <div className="decision-card" aria-label="Example system decision summary">
          <div className="card-topline">
            <span><i /> Recommended system</span>
            <small>Planning estimate</small>
          </div>
          <div className="system-size">
            <span>Solar + storage</span>
            <strong>48 <small>kWp</small> <b>+</b> 92 <small>kWh</small></strong>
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
            <div><span>Energy coverage</span><strong>84%</strong></div>
            <div><span>Grid reduction</span><strong>67%</strong></div>
            <div><span>Est. payback</span><strong>5.8 yr</strong></div>
          </div>
          <div className="recommendation"><span>Next best action</span><p>Shift 18 kWh of evening demand into the solar window.</p></div>
        </div>
      </section>

      <section className="outcomes shell" aria-label="V2 principles">
        {outcomes.map((item) => (
          <article key={item.label}>
            <strong>{item.value}</strong>
            <div><h2>{item.label}</h2><p>{item.detail}</p></div>
          </article>
        ))}
      </section>

      <section id="approach" className="approach shell">
        <div className="section-intro">
          <p className="eyebrow"><span /> A smaller product model</p>
          <h2>One guided journey,<br />not nine destinations.</h2>
          <p>V2 is organized around the decision the user needs to make—not the internal modules that calculate it.</p>
        </div>
        <div className="flow-list">
          {flow.map((item) => (
            <article key={item.index}>
              <span>{item.index}</span>
              <div><h3>{item.title}</h3><p>{item.text}</p></div>
              <b>↗</b>
            </article>
          ))}
        </div>
      </section>

      <section id="architecture" className="architecture shell">
        <p>Built to stay understandable</p>
        <div className="architecture-line">
          <span>Next.js web</span><i>→</i><span>Shared contracts</span><i>→</i><span>Python science</span>
        </div>
        <small>Rust joins only when offline field tools or measured compute workloads justify it.</small>
      </section>

      <section id="workspace" className="workspace shell">
        <div><p className="eyebrow"><span /> Foundation ready</p><h2>The lighter SafariCharge starts here.</h2></div>
        <p>The next build step is the three-part workspace: Overview, Plan, and Projects.</p>
      </section>
    </main>
  );
}
