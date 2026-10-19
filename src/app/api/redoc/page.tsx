import Link from "next/link";
import { StimaPulse_OPENAPI_SPEC } from "@/lib/api/openapi-spec";
import styles from "./redoc.module.css";

export const metadata = {
  title: "StimaPulse API Reference (Redoc)",
  description: "Complete OpenAPI 3.1 technical reference for StimaPulse APIs",
};

export default function RedocPage() {
  const spec = StimaPulse_OPENAPI_SPEC;

  return (
    <main className={`api-reference ${styles.page}`}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>
            {spec.info.title}
          </h1>
          <span className={styles.version}>Version {spec.info.version} (OpenAPI 3.1.0)</span>
        </div>
        <div className={styles.actions}>
          <Link href="/api/docs" className={styles.primary}>
            Interactive Swagger View
          </Link>
          <a
            href="/api/openapi.json"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.secondary}
          >
            Download JSON Spec
          </a>
        </div>
      </header>

      <div className={`api-reference-layout ${styles.layout}`}>
        {/* Sidebar */}
        <aside className={styles.sidebar}>
          <h3 className={styles.sidebarHeading}>
            Overview
          </h3>
          <p className={styles.sidebarText}>
            Deterministic simulation, battery electrochemical degradation, and regional tariff services.
          </p>

          <h3 className={styles.sidebarHeading}>
            Endpoints
          </h3>
          <ul className={styles.endpoints}>
            {Object.entries(spec.paths).map(([path, methods]) => (
              <li key={path}>
                <a href={`#${path.replace(/[^a-zA-Z0-9]/g, "-")}`}>
                  <span className={styles.method}>
                    {Object.keys(methods)[0].toUpperCase()}
                  </span>
                  {path}
                </a>
              </li>
            ))}
          </ul>
        </aside>

        {/* Content Area */}
        <div className={styles.content}>
          {Object.entries(spec.paths).map(([path, methods]) => {
            const [methodKey, rawOp] = Object.entries(methods)[0];
            const op = rawOp as { summary?: string; description?: string; responses: Record<string, { description?: string }> };
            const anchor = path.replace(/[^a-zA-Z0-9]/g, "-");

            return (
              <article key={path} id={anchor} className={styles.operation}>
                <div className={styles.operationHead}>
                  <span className={methodKey === "post" ? `${styles.verb} ${styles.post}` : styles.verb}>
                    {methodKey}
                  </span>
                  <h2 className={styles.path}>
                    {path}
                  </h2>
                </div>
                <h3 className={styles.summary}>
                  {op.summary}
                </h3>
                <p className={styles.description}>{op.description}</p>

                <h4 className={styles.responsesHeading}>
                  Responses
                </h4>
                <div className={styles.response}>
                  <span className={styles.status}>200 OK</span>
                  <span className={styles.responseText}>
                    {op.responses["200"]?.description}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </main>
  );
}
