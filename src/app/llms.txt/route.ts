const BODY = `# SafariCharge

> Institutional decision support for solar, battery storage, and EV charging
> infrastructure in African energy markets. SafariCharge helps schools,
> campuses, fleet operators, commercial facilities, and delivery teams plan,
> justify, procure, and monitor energy infrastructure with the assumptions
> behind every result kept visible.

## Public pages
- /: Product overview
- /solutions: Institutional use cases (education, fleets, facilities, delivery teams)
- /solutions/schools: School decision pack, engagement path, supplier requirements, and engineering review boundary
- /deliverables: Assessments, reports, proposals, procurement records, performance evidence
- /methodology: Inputs, versioned calculations, scenarios, uncertainty, validation gates
- /trust: Security, privacy, evidence, availability, operations, disclosed gaps
- /company: Purpose, approach, and direction
- /contact: Request an institutional assessment
- /privacy: Privacy notice
- /terms: Terms of service
- /cookie-policy: Cookie and browser-storage policy

## Product facts
- Browser previews are non-authoritative planning aids.
- Persisted server runs are authoritative and versioned; reports cite the engine version.
- Regional values (tariffs, solar resource, equipment prices) are supplied as data, never assumed by the calculation engine.
- Unavailable forecasts, telemetry, and external services are reported as unavailable rather than substituted with invented values.
- SafariCharge is planning software. Site surveys, protection studies, stamped designs, installation, and commissioning remain the responsibility of licensed professionals.
`;

export function GET() {
  return new Response(BODY, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
