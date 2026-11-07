"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export type ProjectStage =
  | "overview"
  | "studio"
  | "assessment"
  | "recommendation"
  | "proposal"
  | "delivery";

export function ProjectJourney({
  scenarioId,
  projectName,
  siteName,
  customer,
  stage: initialStage,
  proposalRunId,
}: {
  scenarioId: string;
  /** The option (scenario) name. */
  projectName: string;
  /** The project (site) the option belongs to, shown in the breadcrumb. */
  siteName?: string;
  /** The customer the project belongs to; the breadcrumb then starts from them. */
  customer?: { id: string; name: string } | null;
  stage: ProjectStage;
  proposalRunId?: string | null;
}) {
  const pathname = usePathname();
  const isOverviewPage = !!(pathname && pathname.endsWith(scenarioId));
  // With a final calculation, "3. Results" is its own page (the report), so
  // scrolling the overview no longer highlights it.
  const tracksScroll = isOverviewPage && !proposalRunId;
  const [scrolledStage, setScrolledStage] = useState<ProjectStage>(initialStage);
  const rawStage = tracksScroll ? scrolledStage : initialStage;
  const activeStage: ProjectStage = rawStage === "overview" ? "recommendation" : rawStage;

  useEffect(() => {
    if (!tracksScroll) return;

    const handleHashChange = () => {
      const hash = window.location.hash;
      if (hash === "#recommendation") setScrolledStage("recommendation");
      else setScrolledStage("overview");
    };

    handleHashChange();

    window.addEventListener("hashchange", handleHashChange);

    const handleScroll = () => {
      const rec = document.getElementById("recommendation");
      if (rec && rec.getBoundingClientRect().top < 300) {
        setScrolledStage("recommendation");
      } else {
        setScrolledStage("overview");
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();

    return () => {
      window.removeEventListener("hashchange", handleHashChange);
      window.removeEventListener("scroll", handleScroll);
    };
  }, [tracksScroll, scenarioId]);

  // The same five stages as Home, the project cards and the Design studio
  // (features/workspace/journey.ts). The project page is the Results stage.
  const stages = [
    { id: "studio", label: "1. Design", href: `/workspace/studio?scenario=${scenarioId}` },
    { id: "assessment", label: "2. Details", href: `/workspace/projects/${scenarioId}/assessment` },
    {
      id: "recommendation",
      label: "3. Results",
      // The latest final (authoritative) report; before one exists, the
      // project page, where the results are calculated.
      href: proposalRunId ? `/workspace/projects/${scenarioId}/report/${proposalRunId}` : `/workspace/projects/${scenarioId}`,
    },
    {
      id: "proposal",
      label: "4. Proposal",
      // Without a calculated run there is no proposal yet; the step is shown
      // as unavailable rather than silently linking back to site inputs.
      href: proposalRunId ? `/workspace/projects/${scenarioId}/proposal/${proposalRunId}` : null,
    },
    { id: "delivery", label: "5. Quotes", href: `/workspace/decisions?section=procurement&scenario=${scenarioId}` },
  ] as const;
  const currentStage = stages.find((item) => item.id === activeStage)?.label.replace(/^\d+\.\s*/, "") ?? "Results";

  return (
    <div className="project-navigation">
      <nav className="workspace-breadcrumbs" aria-label="Breadcrumb">
        <ol>
          {customer ? (
            <>
              <li><Link href="/workspace/customers">Customers</Link></li>
              <li><Link href={`/workspace/customers/${customer.id}`}>{customer.name}</Link></li>
            </>
          ) : (
            <li><Link href="/workspace/projects">Projects</Link></li>
          )}
          {siteName && siteName.trim().toLowerCase() !== projectName.trim().toLowerCase() && <li>{siteName}</li>}
          <li><Link href={`/workspace/projects/${scenarioId}`}>{projectName}</Link></li>
          <li aria-current="page">{currentStage}</li>
        </ol>
      </nav>
      <nav className="project-journey" aria-label="Project journey">
        {stages.map((item) => item.href === null ? (
          <span
            key={item.id}
            className="unavailable"
            aria-disabled="true"
            title="Available after the recommendation is calculated"
          >
            {item.label}
          </span>
        ) : (
          <Link
            key={item.id}
            className={activeStage === item.id ? "active" : undefined}
            aria-current={activeStage === item.id ? "step" : undefined}
            href={item.href}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
