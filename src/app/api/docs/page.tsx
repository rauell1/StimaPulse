"use client";

import { useState } from "react";
import Link from "next/link";
import styles from "./docs.module.css";

interface EndpointDoc {
  id: string;
  method: "GET" | "POST";
  path: string;
  title: string;
  description: string;
  defaultPayload?: string;
  curlExample: string;
  tsExample: string;
  pythonExample: string;
}

const ENDPOINTS: EndpointDoc[] = [
  {
    id: "battery-health",
    method: "POST",
    path: "/api/v1/sp/battery/health",
    title: "Battery Health Score & Degradation Model",
    description:
      "Evaluates ASTM E1049-85 Rainflow cycle counting, Arrhenius thermal acceleration, and calendar vs. cycling degradation across a 15-year horizon.",
    defaultPayload: JSON.stringify(
      {
        usableKwh: 50.0,
        maxChargeKw: 25.0,
        maxDischargeKw: 25.0,
        ambientTempC: 30.0,
        chemistry: "LFP",
        capexMinor: 250000000,
      },
      null,
      2,
    ),
    curlExample: `curl -X POST https://solar.rauell.systems/api/v1/sp/battery/health \\
  -H "Content-Type: application/json" \\
  -d '{"usableKwh": 50, "ambientTempC": 30, "chemistry": "LFP"}'`,
    tsExample: `import { SafariChargeClient } from "@safaricharge/sdk";

const client = new SafariChargeClient({ apiKey: process.env.SAFARICHARGE_API_KEY });

const health = await client.battery.evaluateHealth({
  usableKwh: 50,
  ambientTempC: 30,
  chemistry: "LFP",
  capexMinor: 250000000,
});

console.log("Health Score:", health.data.healthScore);
console.log("Remaining Useful Life:", health.data.remainingUsefulLifeYears, "years");`,
    pythonExample: `import requests

response = requests.post(
    "https://solar.rauell.systems/api/v1/sp/battery/health",
    json={
        "usableKwh": 50.0,
        "ambientTempC": 30.0,
        "chemistry": "LFP"
    }
)
data = response.json()
print("Health Score:", data["data"]["healthScore"])`,
  },
  {
    id: "simulate",
    method: "POST",
    path: "/api/v1/sp/simulate",
    title: "Deterministic Energy Simulation & Dispatch",
    description:
      "Calculates hourly energy balances, solar generation, battery SOC, grid import/export, and financial returns for a representative day.",
    defaultPayload: JSON.stringify(
      {
        pv: { dcKwp: 20.0 },
        inverter: { acKw: 15.0 },
        battery: { usableKwh: 30.0, maxChargeKw: 15.0, maxDischargeKw: 15.0 },
        loadKwByHour: [
          3, 3, 2, 2, 4, 7, 12, 16, 18, 20, 21, 20,
          18, 16, 14, 13, 12, 11, 14, 15, 12, 8, 5, 4
        ],
      },
      null,
      2,
    ),
    curlExample: `curl -X POST https://solar.rauell.systems/api/v1/sp/simulate \\
  -H "Content-Type: application/json" \\
  -d '{"pv": {"dcKwp": 20}, "battery": {"usableKwh": 30}}'`,
    tsExample: `import { SafariChargeClient } from "@safaricharge/sdk";

const client = new SafariChargeClient();

const result = await client.simulation.run({
  pv: { dcKwp: 20 },
  inverter: { acKw: 15 },
  battery: { usableKwh: 30, maxChargeKw: 15, maxDischargeKw: 15 },
});

console.log("Solar AC Day:", result.data.dispatch.solarKwhDay);
console.log("Year 1 Savings:", result.data.financial.savingsYear1Minor);`,
    pythonExample: `import requests

payload = {
    "pv": {"dcKwp": 20.0},
    "inverter": {"acKw": 15.0},
    "battery": {"usableKwh": 30.0, "maxChargeKw": 15.0, "maxDischargeKw": 15.0}
}
response = requests.post("https://solar.rauell.systems/api/v1/sp/simulate", json=payload)
print("Solar generation:", response.json()["data"]["dispatch"]["solarKwhDay"], "kWh/day")`,
  },
  {
    id: "tariffs",
    method: "GET",
    path: "/api/v1/sp/tariffs",
    title: "Regional Utility Tariffs & TOU Schedules",
    description:
      "Fetches approved utility rate structures for Kenya Power (KPLC), Umeme, and regional utilities including TOU energy windows and EPRA pass-through surcharges.",
    curlExample: `curl https://solar.rauell.systems/api/v1/sp/tariffs?country=KE`,
    tsExample: `import { SafariChargeClient } from "@safaricharge/sdk";

const client = new SafariChargeClient();
const tariffs = await client.tariffs.list({ country: "KE" });
console.log("Available Tariffs:", tariffs.data.map(t => t.slug));`,
    pythonExample: `import requests

response = requests.get("https://solar.rauell.systems/api/v1/sp/tariffs", params={"country": "KE"})
for tariff in response.json()["data"]:
    print(tariff["slug"], tariff["utility"])`,
  },
  {
    id: "components",
    method: "GET",
    path: "/api/v1/sp/components",
    title: "Equipment Catalog & Regional Costbook",
    description:
      "Retrieves verified technical parameters and local East African distributor pricing for solar panels, commercial inverters, and battery storage modules.",
    curlExample: `curl https://solar.rauell.systems/api/v1/sp/components?category=batteries`,
    tsExample: `import { SafariChargeClient } from "@safaricharge/sdk";

const client = new SafariChargeClient();
const components = await client.components.get({ category: "batteries" });
console.log("Batteries:", components.data);`,
    pythonExample: `import requests

response = requests.get("https://solar.rauell.systems/api/v1/sp/components", params={"category": "batteries"})
print("Batteries catalog:", response.json()["data"])`,
  },
];

export default function ApiDocsPage() {
  const [activeTab, setActiveTab] = useState<Record<string, "curl" | "ts" | "py">>({
    "battery-health": "curl",
    simulate: "curl",
    tariffs: "curl",
    components: "curl",
  });

  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const [responses, setResponses] = useState<Record<string, string>>({});

  async function handleExecute(endpoint: EndpointDoc) {
    setLoading((prev) => ({ ...prev, [endpoint.id]: true }));
    try {
      const options: RequestInit = {
        method: endpoint.method,
        headers: { "Content-Type": "application/json" },
      };
      if (endpoint.method === "POST" && endpoint.defaultPayload) {
        options.body = endpoint.defaultPayload;
      }
      const startTime = performance.now();
      const res = await fetch(endpoint.path, options);
      const latency = Math.round(performance.now() - startTime);
      const json = await res.json();
      setResponses((prev) => ({
        ...prev,
        [endpoint.id]: `HTTP ${res.status} (${latency}ms)\n` + JSON.stringify(json, null, 2),
      }));
    } catch (err) {
      setResponses((prev) => ({
        ...prev,
        [endpoint.id]: `Execution failed: ${err instanceof Error ? err.message : String(err)}`,
      }));
    } finally {
      setLoading((prev) => ({ ...prev, [endpoint.id]: false }));
    }
  }

  return (
    <main className={styles.container}>
      <header className={styles.hero}>
        <span className={styles.badge}>OpenAPI 3.1.0</span>
        <h1>SafariCharge Developer API</h1>
        <p>
          Deterministic energy simulation, electrochemical battery health, and regional African
          tariff calculation APIs for engineering platforms, EPC contractors, and clean energy software.
        </p>
        <div className={styles.linkBar}>
          <a className={styles.linkBtn} href="/api/openapi.json" target="_blank" rel="noopener noreferrer">
            Raw OpenAPI 3.1 JSON ↓
          </a>
          <Link className={styles.linkBtn} href="/api/redoc">
            Open Redoc View →
          </Link>
          <a className={styles.linkBtn} href="https://github.com/rauell1/safaricharge-v2" target="_blank" rel="noopener noreferrer">
            SDK &amp; GitHub Repo ↗
          </a>
        </div>
      </header>

      <section>
        {ENDPOINTS.map((ep) => {
          const tab = activeTab[ep.id] || "curl";
          const isPending = loading[ep.id] || false;
          const resText = responses[ep.id];

          return (
            <article key={ep.id} className={styles.endpointCard} id={ep.id}>
              <div className={styles.endpointHeader}>
                <div className={styles.pathTitle}>
                  <span className={`${styles.methodBadge} ${ep.method === "POST" ? styles.methodPost : styles.methodGet}`}>
                    {ep.method}
                  </span>
                  <span className={styles.pathText}>{ep.path}</span>
                </div>
                <strong>{ep.title}</strong>
              </div>

              <div className={styles.endpointBody}>
                <p className={styles.endpointDesc}>{ep.description}</p>

                <div className={styles.sectionTitle}>Example Request Code</div>
                <div className={styles.tabBar}>
                  <button
                    className={`${styles.tabBtn} ${tab === "curl" ? styles.tabBtnActive : ""}`}
                    onClick={() => setActiveTab((prev) => ({ ...prev, [ep.id]: "curl" }))}
                  >
                    cURL
                  </button>
                  <button
                    className={`${styles.tabBtn} ${tab === "ts" ? styles.tabBtnActive : ""}`}
                    onClick={() => setActiveTab((prev) => ({ ...prev, [ep.id]: "ts" }))}
                  >
                    TypeScript SDK
                  </button>
                  <button
                    className={`${styles.tabBtn} ${tab === "py" ? styles.tabBtnActive : ""}`}
                    onClick={() => setActiveTab((prev) => ({ ...prev, [ep.id]: "py" }))}
                  >
                    Python
                  </button>
                </div>

                <div className={styles.codeBox}>
                  <code>{tab === "curl" ? ep.curlExample : tab === "ts" ? ep.tsExample : ep.pythonExample}</code>
                </div>

                <div className={styles.interactiveArea}>
                  <button
                    className={styles.execBtn}
                    onClick={() => handleExecute(ep)}
                    disabled={isPending}
                  >
                    {isPending ? "Executing Request..." : "Try It Out: Execute Live"}
                  </button>

                  {resText && (
                    <div className={styles.responseBox}>
                      <span className={`${styles.statusTag} ${styles.status200}`}>Response</span>
                      <code>{resText}</code>
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </main>
  );
}
