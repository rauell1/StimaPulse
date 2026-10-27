import type { DesignAssessment } from "@/domain/design-assessment";

/** Overall grade with the six sub-scores behind it. */
export function DesignAssessmentCard({ assessment }: { assessment: DesignAssessment }) {
  const tone = (score: number) => score >= 70 ? "good" : score >= 40 ? "warn" : "bad";
  return (
    <section className="studio-assessment" aria-labelledby="studio-assessment-title">
      <header className="studio-assessment-header">
        <div className="studio-grade" data-tone={tone(assessment.score)} aria-label={`Grade ${assessment.grade}, ${assessment.score} out of 100`}>
          <strong>{assessment.grade}</strong>
          <span>{assessment.score}/100</span>
        </div>
        <div>
          <h3 id="studio-assessment-title">System design assessment</h3>
          <p className="studio-note">Average of the sub-scores that apply to this design, from the 8,760-hour run and the project finance. A 85+, B 70+, C 55+, D 40+, F below.</p>
        </div>
      </header>
      <table className="studio-table studio-subscores">
        <thead><tr><th scope="col">Dimension</th><th scope="col">Score</th><th scope="col">Rating</th></tr></thead>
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
