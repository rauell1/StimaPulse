import Link from "next/link";
import { StimaPulse_OPENAPI_SPEC } from "@/lib/api/openapi-spec";

export const metadata = {
  title: "StimaPulse API Reference (Redoc)",
  description: "Complete OpenAPI 3.1 technical reference for StimaPulse APIs",
};

export default function RedocPage() {
  const spec = StimaPulse_OPENAPI_SPEC;

  return (
    <main className="api-reference" style={{ background: "#ffffff", minHeight: "100vh", color: "#111827", fontFamily: "system-ui, sans-serif" }}>
      <header
        style={{
          borderBottom: "1px solid #e5e7eb",
          padding: "1.25rem 2rem",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "1rem",
          background: "#fafafa",
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: "1.35rem", fontWeight: 800, color: "#13241f" }}>
            {spec.info.title}
          </h1>
          <span style={{ fontSize: "0.8rem", color: "#4b5563" }}>Version {spec.info.version} (OpenAPI 3.1.0)</span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem" }}>
          <Link
            href="/api/docs"
            style={{
              padding: "0.45rem 0.9rem",
              background: "#136f52",
              color: "#ffffff",
              borderRadius: "6px",
              textDecoration: "none",
              fontSize: "0.85rem",
              fontWeight: 600,
            }}
          >
            Interactive Swagger View
          </Link>
          <a
            href="/api/openapi.json"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              padding: "0.45rem 0.9rem",
              border: "1px solid #d1d5db",
              background: "#ffffff",
              borderRadius: "6px",
              textDecoration: "none",
              fontSize: "0.85rem",
              fontWeight: 600,
              color: "#374151",
            }}
          >
            Download JSON Spec
          </a>
        </div>
      </header>

      <div className="api-reference-layout" style={{ display: "grid", gridTemplateColumns: "260px minmax(0,1fr)", maxWidth: "1400px", margin: "0 auto" }}>
        {/* Sidebar */}
        <aside style={{ borderRight: "1px solid #e5e7eb", padding: "1.5rem 1rem", fontSize: "0.85rem" }}>
          <h3 style={{ textTransform: "uppercase", fontSize: "0.75rem", letterSpacing: "0.05em", color: "#9ca3af", marginBottom: "0.75rem" }}>
            Overview
          </h3>
          <p style={{ margin: "0 0 1.25rem 0", color: "#4b5563", lineHeight: 1.5 }}>
            Deterministic simulation, battery electrochemical degradation, and regional tariff services.
          </p>

          <h3 style={{ textTransform: "uppercase", fontSize: "0.75rem", letterSpacing: "0.05em", color: "#9ca3af", marginBottom: "0.75rem" }}>
            Endpoints
          </h3>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "0.6rem" }}>
            {Object.entries(spec.paths).map(([path, methods]) => (
              <li key={path}>
                <a
                  href={`#${path.replace(/[^a-zA-Z0-9]/g, "-")}`}
                  style={{ color: "#136f52", textDecoration: "none", fontWeight: 600, display: "block" }}
                >
                  <span style={{ fontSize: "0.7rem", padding: "0.15rem 0.35rem", borderRadius: "4px", background: "#e5e7eb", marginRight: "0.4rem", color: "#1f2937" }}>
                    {Object.keys(methods)[0].toUpperCase()}
                  </span>
                  {path}
                </a>
              </li>
            ))}
          </ul>
        </aside>

        {/* Content Area */}
        <div style={{ padding: "2rem" }}>
          {Object.entries(spec.paths).map(([path, methods]) => {
            const [methodKey, rawOp] = Object.entries(methods)[0];
            const op = rawOp as { summary?: string; description?: string; responses: Record<string, { description?: string }> };
            const anchor = path.replace(/[^a-zA-Z0-9]/g, "-");

            return (
              <article
                key={path}
                id={anchor}
                style={{
                  marginBottom: "3rem",
                  paddingBottom: "2rem",
                  borderBottom: "1px solid #e5e7eb",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", marginBottom: "0.5rem" }}>
                  <span
                    style={{
                      padding: "0.25rem 0.6rem",
                      borderRadius: "6px",
                      fontSize: "0.75rem",
                      fontWeight: 800,
                      background: methodKey === "post" ? "#d1fae5" : "#dbeafe",
                      color: methodKey === "post" ? "#065f46" : "#1e40af",
                      textTransform: "uppercase",
                      fontFamily: "monospace",
                    }}
                  >
                    {methodKey}
                  </span>
                  <h2 style={{ margin: 0, fontSize: "1.4rem", fontFamily: "monospace", color: "#111827" }}>
                    {path}
                  </h2>
                </div>
                <h3 style={{ margin: "0.25rem 0 0.75rem 0", fontSize: "1.1rem", color: "#374151" }}>
                  {op.summary}
                </h3>
                <p style={{ color: "#4b5563", lineHeight: 1.6, maxWidth: "800px" }}>{op.description}</p>

                <h4 style={{ textTransform: "uppercase", fontSize: "0.8rem", letterSpacing: "0.05em", color: "#6b7280", marginTop: "1.5rem" }}>
                  Responses
                </h4>
                <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: "8px", padding: "1rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <span style={{ fontWeight: 700, color: "#059669" }}>200 OK</span>
                    <span style={{ color: "#6b7280", fontSize: "0.85rem" }}>
                      {op.responses["200"]?.description}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </main>
  );
}
