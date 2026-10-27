import type { DesignAssessment } from "@/domain/design-assessment";

/** The six sub-scores behind the design grade, with the evidence and scale for each. */
export function DesignAssessmentCard({ assessment }: { assessment: DesignAssessment }) {
  const tone = (score: number) => score >= 70 ? "good" : score >= 40 ? "warn" : "bad";
  return (
    <section className="studio-assessment" aria-label={`Design grade ${assessment.grade}, ${assessment.score} out of 100`}>
      <p className="studio-note">The grade is the average of the scores below that apply to this design: A is 85 or more, B 70, C 55, D 40, F below 40.</p>
      <table className="studio-table studio-subscores">
        <thead><tr><th scope="col">What we checked</th><th scope="col">Score</th><th scope="col">Rating</th></tr></thead>
        <tbody>
          {assessment.dimensions.map(item => (
            <tr key={item.id}>
              <th scope="row">
                <strong>{item.label}</strong>
                <small>{item.evidence}</small>
                <small className="studio-subscore-basis">{item.basis}</small>
              </th>
              <td>
                {item.score === null ? <span className="studio-note">n/a</span> : (
                  <span className="studio-meter" data-tone={tone(item.score)}>
                    <svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="8" rx="4" className="studio-meter-track" /><rect width={Math.max(2, item.score)} height="8" rx="4" className="studio-meter-fill" /></svg>
                    <b>{item.score}/100</b>
                  </span>
                )}
              </td>
              <td data-tone={item.score === null ? undefined : tone(item.score)} className="studio-rating">{item.rating ?? "Not applicable"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
