import Link from "next/link";
import { nextJourneyStep, type JourneyStep } from "../start-to-finish";

/**
 * Home's guide from nothing to a proposal: every step in order, the ones
 * already done ticked, and one button for the next.
 */
export function StartToFinish({ steps }: { steps: readonly JourneyStep[] }) {
  const next = nextJourneyStep(steps);
  return (
    <section className="start-to-finish ws-card" aria-labelledby="start-to-finish-title">
      <p className="eyebrow"><span /> Start to finish</p>
      <h2 id="start-to-finish-title">{next ? next.title : "You have walked the whole path."}</h2>
      <ol>
        {steps.map((step, index) => {
          const current = step.id === next?.id;
          return (
            <li key={step.id} className={step.done ? "done" : current ? "current" : undefined} aria-current={current ? "step" : undefined}>
              <span className="start-to-finish-mark" aria-hidden="true">{step.done ? "✓" : index + 1}</span>
              <div>
                <strong>{step.title}</strong>
                <span>{step.done ? "Done" : step.text}</span>
              </div>
              {current && <Link className="primary-button" href={step.href}>{step.cta}</Link>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
