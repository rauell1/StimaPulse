import { JOURNEY_STAGES, type JourneyStageState } from "../journey";

const STATE_WORDS: Record<JourneyStageState, string> = { done: "done", current: "now", optional: "optional", todo: "to do" };

/** The five project stages in one small strip, the same wherever a project appears. */
export function JourneyMini({ states, label = "Where this project is" }: { states: Record<(typeof JOURNEY_STAGES)[number]["id"], JourneyStageState>; label?: string }) {
  return (
    <ol className="journey-mini" aria-label={label}>
      {JOURNEY_STAGES.map((stage, index) => (
        <li key={stage.id} data-state={states[stage.id]} aria-current={states[stage.id] === "current" ? "step" : undefined}>
          <span className="journey-mini-dot" aria-hidden="true">{states[stage.id] === "done" ? "✓" : index + 1}</span>
          <span className="journey-mini-label">{stage.label}<span className="sr-only">, {STATE_WORDS[states[stage.id]]}</span></span>
        </li>
      ))}
    </ol>
  );
}
