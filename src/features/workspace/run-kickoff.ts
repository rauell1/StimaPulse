import "server-only";
import { after } from "next/server";
import { processAuthoritativeRun } from "./run-worker";
import { logger } from "@/lib/observability/logger";

/**
 * Execute already-authorized, durable work after the response even if queue
 * delivery is unavailable. The worker's atomic lease arbitrates with QStash;
 * retries, cancellation and tenant fencing remain enforced in the worker.
 */
export function scheduleAuthoritativeRunRecovery(runId: string, publication?: () => Promise<void>) {
  after(async () => {
    const recover = async () => {
      try {
        await processAuthoritativeRun(runId);
      } catch {
        // The worker released its attempt back to the durable outbox for retry.
        logger.error("authoritative run recovery failed", { runId });
      }
    };
    // A slow/unavailable publisher must not consume the request lifetime before
    // local work starts. Start both paths after the response, independently.
    await Promise.allSettled([recover(), Promise.resolve().then(publication)]);
  });
}
