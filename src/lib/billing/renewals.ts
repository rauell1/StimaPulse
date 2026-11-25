/** Paid plans are retired; keep deployed cron schedules compatible. */
export function queuePlanRenewals(): Promise<void> {
  return Promise.resolve();
}
