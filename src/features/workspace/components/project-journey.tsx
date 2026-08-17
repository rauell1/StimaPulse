"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export type ProjectStage =
  | "overview"
  | "assessment"
  | "recommendation"
  | "proposal"
  | "delivery";

export function ProjectJourney({
  scenarioId,
  stage: initialStage,
  proposalRunId,
}: {
  scenarioId: string;
  stage: ProjectStage;
  proposalRunId?: string | null;
}) {
  const pathname = usePathname();
  const [activeStage, setActiveStage] = useState<ProjectStage>(initialStage);

  useEffect(() => {
    // If we're not on the main overview page, rely on the passed stage
    if (!pathname?.endsWith(scenarioId)) {
      setActiveStage(initialStage);
      return;
    }

    const handleHashChange = () => {
      const hash = window.location.hash;
      if (hash === "#recommendation") setActiveStage("recommendation");
      else if (hash === "#proposal" && !proposalRunId) setActiveStage("proposal");
      else setActiveStage("overview");
    };

    // Initial check
    handleHashChange();

    // Listen for hash changes
    window.addEventListener("hashchange", handleHashChange);
    
    // Also set up IntersectionObserver for scroll tracking on the main page
    const observer = new IntersectionObserver(
      (entries) => {
        // Find the most visible section
        const visibleEntries = entries.filter(e => e.isIntersecting);
        if (visibleEntries.length > 0) {
          // Sort by intersection ratio (most visible first)
          visibleEntries.sort((a, b) => b.intersectionRatio - a.intersectionRatio);
          const id = visibleEntries[0].target.id;
          if (id === "recommendation") setActiveStage("recommendation");
          else if (id === "proposal" && !proposalRunId) setActiveStage("proposal");
          else if (id === "overview-top") setActiveStage("overview");
        }
      },
      { threshold: 0.5, rootMargin: "-100px 0px -100px 0px" }
    );

    const sections = [
      document.getElementById("recommendation"),
      document.getElementById("proposal"),
    ].filter(Boolean) as HTMLElement[];

    // Add a dummy target for the top of the page if needed, or just let scroll handling 
    // fallback if no other section is intersecting.

    sections.forEach(s => observer.observe(s));

    return () => {
      window.removeEventListener("hashchange", handleHashChange);
      observer.disconnect();
    };
  }, [pathname, scenarioId, initialStage, proposalRunId]);

  const stages = [
    { id: "overview", label: "1. Overview", href: `/workspace/projects/${scenarioId}` },
    { id: "assessment", label: "2. Assessment", href: `/workspace/projects/${scenarioId}/assessment` },
    { id: "recommendation", label: "3. Recommendation", href: `/workspace/projects/${scenarioId}#recommendation` },
    {
      id: "proposal",
      label: "4. Proposal",
      href: proposalRunId
        ? `/workspace/projects/${scenarioId}/proposal/${proposalRunId}`
        : `/workspace/projects/${scenarioId}#proposal`,
    },
    { id: "delivery", label: "5. Delivery", href: `/workspace/decisions?scenario=${scenarioId}` },
  ] as const;

  return (
    <nav className="project-journey" aria-label="Project journey">
      {stages.map((item) => (
        <Link
          key={item.id}
          className={activeStage === item.id ? "active" : undefined}
          aria-current={activeStage === item.id ? "step" : undefined}
          href={item.href}
          onClick={(e) => {
            if (item.id === "overview" && pathname?.endsWith(scenarioId)) {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
              window.history.pushState(null, '', pathname);
              setActiveStage("overview");
            }
          }}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
