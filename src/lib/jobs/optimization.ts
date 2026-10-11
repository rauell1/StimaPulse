import "server-only";

import { Client } from "@upstash/qstash";
import { serverEnv } from "@/lib/config/env";

export interface OptimizationJob { type: "optimization-study"; studyId: string }

export async function dispatchOptimizationStudy(studyId: string) {
  const env = serverEnv();
  if (env.BACKGROUND_JOBS_MODE === "inline") return { mode: "inline" as const };
  const client = new Client({ token: env.QSTASH_TOKEN!, baseUrl: env.QSTASH_URL });
  const result = await client.publishJSON({
    url: new URL("/api/jobs/optimization", env.APP_BASE_URL!).toString(),
    body: { type: "optimization-study", studyId } satisfies OptimizationJob,
    retries: 5,
    timeout: 60,
    deduplicationId: `optimization-study-${studyId}`,
    flowControl: { key: "optimization-studies", parallelism: 2, rate: 10, period: "1m" },
    label: "optimization-study",
  });
  return { mode: "qstash" as const, messageId: result.messageId };
}
