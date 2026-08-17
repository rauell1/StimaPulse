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
    
    // Simpler scroll tracking
    const handleScroll = () => {
      const rec = document.getElementById("recommendation");
      const prop = document.getElementById("proposal");
      
      // Determine which section is currently at or near the top of the viewport
      // 300px gives a nice threshold so it only switches when the section is clearly in focus
      if (prop && !proposalRunId && prop.getBoundingClientRect().top < 300) {
        setActiveStage("proposal");
      } else if (rec && rec.getBoundingClientRect().top < 300) {
        setActiveStage("recommendation");
      } else {
        setActiveStage("overview");
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    // Trigger once on mount to set correct initial state
    handleScroll();

    return () => {
      window.removeEventListener("hashchange", handleHashChange);
      window.removeEventListener("scroll", handleScroll);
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
