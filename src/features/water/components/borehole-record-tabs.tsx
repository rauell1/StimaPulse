/** Timeline and documents tabs of the borehole page. */

import { type BoreholeView, Section } from "./borehole-ui";
import { DocumentForm, EventForm } from "./water-forms";

export function BoreholeTimelineTab({ view }: { view: BoreholeView }) {
  const { boreholeId, canWrite, events } = view;
  return (
    <Section
      title="Asset timeline"
      eyebrow="Engineering history"
      action={canWrite && (
        <details>
          <summary>Add event</summary>
          <EventForm boreholeId={boreholeId} />
        </details>
      )}
    >
      {events.length === 0 ? (
        <p className="ws-muted">No events recorded. Build a permanent engineering history by adding key milestones: drilling, test pumping, pump installation, inspections and maintenance.</p>
      ) : (
        <ol className="asset-timeline">
          {events.map((event) => (
            <li key={event.id} className="timeline-entry">
              <div className="timeline-date">{event.eventDate}</div>
              <div className="timeline-dot" />
              <div className="timeline-body">
                <span className={`timeline-type timeline-type-${event.eventType}`}>{event.eventType.replace(/-/g, " ")}</span>
                <p className="timeline-title">{event.title}</p>
                {event.notes && <p className="timeline-notes">{event.notes}</p>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

export function BoreholeDocumentsTab({ view }: { view: BoreholeView }) {
  const { boreholeId, canWrite, documents } = view;
  return (
    <Section
      title="Document vault"
      eyebrow="Records"
      action={canWrite && (
        <details>
          <summary>Register document</summary>
          <DocumentForm boreholeId={boreholeId} />
        </details>
      )}
    >
      {documents.length === 0 ? (
        <p className="ws-muted">No documents registered. Link engineering records, reports, datasheets and permits to maintain a complete asset file.</p>
      ) : (
        <div className="water-table-wrap">
          <table className="report-table">
            <thead>
              <tr><th>Category</th><th>Title</th><th>Registered</th><th>Link</th></tr>
            </thead>
            <tbody>
              {documents.map((doc) => (
                <tr key={doc.id}>
                  <td>{doc.category.replace(/-/g, " ")}</td>
                  <td>{doc.title}</td>
                  <td>{new Date(doc.createdAt).toLocaleDateString("en-KE")}</td>
                  <td>
                    <a href={doc.objectKey} target="_blank" rel="noopener noreferrer" className="water-doc-link">
                      Open ↗
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}
