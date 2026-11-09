"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { resolveProposalVideoPanelState } from "../state-machines";
import { ShareToWhatsAppButton } from "./share-proposal";

type Format = "vertical" | "landscape";
interface Video { format: Format; status: "queued" | "rendering" | "ready" | "failed"; message: string | null }

const FORMATS: { id: Format; label: string; hint: string }[] = [
  { id: "vertical", label: "Vertical", hint: "WhatsApp and phones" },
  { id: "landscape", label: "Landscape", hint: "Email and meetings" },
];
const POLL_MS = 6_000;

/** Current videos for the run, or null when the refresh failed (retried on the next poll). */
async function fetchVideos(endpoint: string): Promise<Video[] | null> {
  try {
    const response = await fetch(endpoint, { cache: "no-store" });
    if (!response.ok) return null;
    return ((await response.json()) as { videos?: Video[] }).videos ?? [];
  } catch {
    return null;
  }
}

/**
 * Proposal video: a 45-second StimaPulse-branded summary of this proposal,
 * rendered in the background. Permission, plan and allowance are enforced by
 * the API; this panel only explains them.
 */
export function ProposalVideoPanel({ runId, free, blockedReason }: { runId: string; free: boolean; blockedReason: string | null }) {
  const endpoint = `/api/runs/${runId}/videos`;
  const [videos, setVideos] = useState<Video[]>([]);
  const [chosen, setChosen] = useState<Record<Format, boolean>>({ vertical: true, landscape: true });
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  // Initial load, then a refresh every few seconds while anything is rendering.
  useEffect(() => {
    let cancelled = false;
    void fetchVideos(endpoint).then((list) => { if (!cancelled && list) setVideos(list); });
    return () => { cancelled = true; };
  }, [endpoint]);
  const panelMachine = resolveProposalVideoPanelState({
    free,
    blockedReason,
    videos,
    chosen,
    busy,
  });
  const working = panelMachine.shouldPoll;
  useEffect(() => {
    if (!working) return;
    const timer = window.setInterval(() => {
      void fetchVideos(endpoint).then((list) => { if (list) setVideos(list); });
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [working, endpoint]);

  const byFormat = new Map(videos.map((video) => [video.format, video]));
  const available = FORMATS.filter((format) => !byFormat.has(format.id));

  async function create(formats: Format[]) {
    if (!formats.length) { setStatus("Choose vertical, landscape or both."); return; }
    setBusy(true);
    setStatus("Starting your video…");
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ formats }) });
      const body = (await response.json().catch(() => ({}))) as { videos?: Video[]; error?: string };
      if (body.videos) setVideos(body.videos);
      // Progress shows on each format below; this line only carries problems.
      setStatus(response.ok ? "" : body.error ?? "The video could not be started. Try again.");
    } catch {
      setStatus("The video could not be started. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="proposal-video no-print"
      aria-labelledby="proposal-video-title"
      data-video-phase={panelMachine.phase}
    >
      <div className="proposal-video-head">
        <h2 id="proposal-video-title">Proposal video</h2>
        <p>A 45-second video of this proposal&apos;s system, cost, savings and payback, in StimaPulse branding, ready to send.</p>
      </div>

      {free ? (
        <p className="proposal-video-note">
          Proposal videos are included with Pro. <Link href="/workspace/subscription">See plans<span className="pro-badge">Pro</span></Link>
        </p>
      ) : blockedReason ? (
        <p className="proposal-video-note">{blockedReason}</p>
      ) : available.length ? (
        <div className="proposal-video-create">
          <fieldset>
            <legend>Formats</legend>
            {available.map((format) => (
              <label key={format.id}>
                <input type="checkbox" checked={chosen[format.id]} onChange={(event) => setChosen({ ...chosen, [format.id]: event.target.checked })} />
                <span><strong>{format.label}</strong> {format.hint}</span>
              </label>
            ))}
          </fieldset>
          <button type="button" className="secondary-button" disabled={busy} onClick={() => void create(available.filter((format) => chosen[format.id]).map((format) => format.id))}>
            {busy ? "Starting…" : "Create video"}
          </button>
        </div>
      ) : null}

      {videos.length ? (
        <ul className="proposal-video-list" aria-live="polite">
          {FORMATS.flatMap((format) => {
            const video = byFormat.get(format.id);
            if (!video) return [];
            const src = `${endpoint}/${format.id}`;
            return [(
              <li key={format.id} className={`proposal-video-item is-${format.id}`}>
                <p className="proposal-video-label"><strong>{format.label}</strong> {format.hint}</p>
                {video.status === "ready" ? (
                  <>
                    <video controls preload="metadata" src={src} aria-label={`${format.label} proposal video`} />
                    <a className="text-link" href={`${src}?download=1`} download>Download {format.label.toLowerCase()} video</a>
                    <ShareToWhatsAppButton
                      title={`Solar proposal ${format.label.toLowerCase()} video`}
                      customText={`Watch our 45-second solar proposal video (${format.label.toLowerCase()}):`}
                      label="Share video on WhatsApp"
                      variant="link"
                    />
                  </>
                ) : video.status === "failed" ? (
                  <>
                    <p className="proposal-video-error">{video.message ?? "The video could not be created."}</p>
                    {!free && !blockedReason ? <button type="button" className="secondary-button" disabled={busy} onClick={() => void create([format.id])}>Try again</button> : null}
                  </>
                ) : (
                  <p className="proposal-video-progress">Rendering. This usually takes two to three minutes, and you can leave this page.</p>
                )}
              </li>
            )];
          })}
        </ul>
      ) : null}

      <p className="doc-toolbar-status" role="status" aria-live="polite">{status}</p>
    </section>
  );
}
