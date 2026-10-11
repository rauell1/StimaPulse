import "server-only";

import { Client } from "@upstash/qstash";
import { serverEnv } from "@/lib/config/env";

export interface ReportArtifactJob {
  type: "report-artifact";
  runId: string;
}

/** Enqueues private reproducibility-artifact generation when Blob is enabled. */
export async function dispatchReportArtifact(runId: string): Promise<void> {
  const env = serverEnv();
  if (env.REPORT_ARTIFACTS_MODE !== "blob") return;
  const client = new Client({ token: env.QSTASH_TOKEN!, baseUrl: env.QSTASH_URL });
  await client.publishJSON({
    url: new URL("/api/jobs/report-artifacts", env.APP_BASE_URL!).toString(),
    body: { type: "report-artifact", runId } satisfies ReportArtifactJob,
    retries: 5,
    timeout: 30,
    deduplicationId: `report-artifact-${runId}`,
    flowControl: { key: "report-artifacts", parallelism: 2 },
    label: "report-artifact",
  });
}
