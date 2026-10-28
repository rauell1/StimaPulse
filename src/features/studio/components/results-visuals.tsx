import type { DesignGrade } from "@/domain/design-assessment";
import type { PrerunCheck } from "../prerun-checks";
import type { StudioStepId } from "../types";

/** The pre-run checklist: one line per earlier step, each with a way back to it. */
export function PrerunChecklist({ checks, onGoTo }: { checks: readonly PrerunCheck[]; onGoTo: (step: StudioStepId) => void }) {
  return (
    <ul className="studio-prerun" aria-label="Ready to calculate">
      {checks.map(check => (
        <li key={check.id} data-state={check.state}>
          <span className="studio-prerun-mark" aria-hidden="true">{check.state === "ready" ? "✓" : check.state === "check" ? "!" : "×"}</span>
          <div>
            <strong>{check.label}</strong>
            <small>{check.detail}</small>
          </div>
          <button type="button" className="studio-link" onClick={() => onGoTo(check.step)} aria-label={`Change ${check.label.toLowerCase()}`}>Change</button>
        </li>
      ))}
    </ul>
  );
}

/** A half-circle gauge for the 0 to 100 design score, coloured by band. */
export function ScoreGauge({ score, grade }: { score: number; grade: DesignGrade }) {
  const clamped = Math.max(0, Math.min(100, score));
  const tone = clamped >= 70 ? "good" : clamped >= 40 ? "warn" : "bad";
  // Arc from the left end (180 degrees) clockwise to the score position.
  const angle = Math.PI * (1 - clamped / 100);
  const x = 60 + 48 * Math.cos(angle), y = 60 - 48 * Math.sin(angle);
  return (
    <svg className="studio-gauge" data-tone={tone} viewBox="0 0 120 72" role="img" aria-label={`Design score ${score} out of 100, grade ${grade}`}>
      <path d="M 12 60 A 48 48 0 0 1 108 60" className="studio-gauge-track" />
      {clamped > 0 && <path d={`M 12 60 A 48 48 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`} className="studio-gauge-value" />}
      <text x="60" y="52" textAnchor="middle" className="studio-gauge-score">{score}</text>
      <text x="60" y="68" textAnchor="middle" className="studio-gauge-grade">Grade {grade}</text>
    </svg>
  );
}
