import "server-only";

import { Client } from "@upstash/qstash";
import { serverEnv } from "@/lib/config/env";

export interface AuthoritativeRunJob {
  type: "authoritative-run";
  runId: string;
}

export type DispatchResult =
  | { mode: "inline" }
  | { mode: "qstash"; messageId: string };

/** Publishes a deduplicated, signed authoritative-run job. */
export async function dispatchAuthoritativeRun(
  runId: string,
): Promise<DispatchResult> {
  const env = serverEnv();
  if (env.BACKGROUND_JOBS_MODE === "inline") return { mode: "inline" };

  const client = new Client({ token: env.QSTASH_TOKEN!, baseUrl: env.QSTASH_URL });
  const result = await client.publishJSON({
    url: new URL("/api/jobs/authoritative-runs", env.APP_BASE_URL!).toString(),
    body: { type: "authoritative-run", runId } satisfies AuthoritativeRunJob,
    retries: 5,
    timeout: 30,
    deduplicationId: `authoritative-run-${runId}`,
    flowControl: {
      key: "authoritative-runs",
      parallelism: 4,
      rate: 20,
      period: "1m",
    },
    label: "authoritative-run",
  });
  return { mode: "qstash", messageId: result.messageId };
}
