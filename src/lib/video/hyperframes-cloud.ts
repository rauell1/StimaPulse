import "server-only";
import { z } from "zod";

/**
 * Minimal client for HeyGen's HyperFrames Cloud render API (/v3). Requests
 * authenticate with the account API key; responses arrive in the standard
 * `{ data: ... }` envelope.
 */

export interface HyperframesCloudConfig {
  apiKey: string;
  baseUrl: string;
  fetchImpl?: typeof fetch;
}

export interface CreateRenderInput {
  /** Zipped project with index.html at its root. */
  projectZip: Uint8Array;
  aspectRatio: "16:9" | "9:16";
  variables: Record<string, string | number>;
  title: string;
  callbackId: string;
  callbackUrl: string;
  idempotencyKey: string;
}

const renderDetailSchema = z.object({
  render_id: z.string().min(1),
  status: z.enum(["queued", "rendering", "completed", "failed"]),
  video_url: z.string().url().nullish(),
  failure_message: z.string().nullish(),
});
export type RenderDetail = z.infer<typeof renderDetailSchema>;

export class HyperframesCloudError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "HyperframesCloudError";
  }
}

const REQUEST_TIMEOUT_MS = 30_000;

async function request(config: HyperframesCloudConfig, path: string, init: RequestInit & { idempotencyKey?: string }): Promise<unknown> {
  const headers: Record<string, string> = { "x-api-key": config.apiKey, accept: "application/json" };
  if (init.body) headers["content-type"] = "application/json";
  if (init.idempotencyKey) headers["Idempotency-Key"] = init.idempotencyKey;
  const response = await (config.fetchImpl ?? fetch)(`${config.baseUrl.replace(/\/+$/, "")}${path}`, {
    method: init.method,
    body: init.body,
    headers,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: "no-store",
  });
  const text = await response.text();
  let parsed: unknown = undefined;
  try {
    parsed = text ? JSON.parse(text) : undefined;
  } catch {
    parsed = undefined;
  }
  if (!response.ok) {
    // Provider messages describe the request, never our secrets; keep them short for logs.
    const message = z.object({ error: z.object({ message: z.string() }) }).safeParse(parsed);
    throw new HyperframesCloudError(message.success ? message.data.error.message.slice(0, 300) : `HyperFrames Cloud returned ${response.status}`, response.status);
  }
  const envelope = z.object({ data: z.unknown() }).safeParse(parsed);
  return envelope.success ? envelope.data.data : parsed;
}

/** Submits a render and returns the provider's render id. */
export async function createRender(config: HyperframesCloudConfig, input: CreateRenderInput): Promise<string> {
  const body = {
    project: { type: "base64", media_type: "application/zip", data: Buffer.from(input.projectZip).toString("base64") },
    fps: 30,
    quality: "standard",
    format: "mp4",
    resolution: "1080p",
    aspect_ratio: input.aspectRatio,
    variables: input.variables,
    title: input.title,
    callback_id: input.callbackId,
    callback_url: input.callbackUrl,
  };
  const data = await request(config, "/v3/hyperframes/renders", { method: "POST", body: JSON.stringify(body), idempotencyKey: input.idempotencyKey });
  const parsed = z.object({ render_id: z.string().min(1) }).safeParse(data);
  if (!parsed.success) throw new HyperframesCloudError("HyperFrames Cloud returned no render id", 502);
  return parsed.data.render_id;
}

/** Reads the authoritative state of a render. */
export async function getRender(config: HyperframesCloudConfig, renderId: string): Promise<RenderDetail> {
  const data = await request(config, `/v3/hyperframes/renders/${encodeURIComponent(renderId)}`, { method: "GET" });
  const parsed = renderDetailSchema.safeParse(data);
  if (!parsed.success) throw new HyperframesCloudError("HyperFrames Cloud returned an unexpected render", 502);
  return parsed.data;
}
