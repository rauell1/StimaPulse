import Link from "next/link";

export type ProjectStage =
  | "overview"
  | "assessment"
  | "recommendation"
  | "proposal"
  | "delivery";

export function ProjectJourney({
  scenarioId,
  stage,
  proposalRunId,
}: {
  scenarioId: string;
  stage: ProjectStage;
  proposalRunId?: string | null;
}) {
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
          className={stage === item.id ? "active" : undefined}
          aria-current={stage === item.id ? "step" : undefined}
          href={item.href}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
