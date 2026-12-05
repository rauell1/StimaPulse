import "server-only";
import { createWorkSignal } from "@/lib/jobs/work-signal";

/**
 * Redis work marker for plan_email_outbox (/api/cron/plan-notifications).
 *
 * Paid plans are retired and outbox rows are only queued on support ticket
 * creation, historical plan-request declines, or manual admin email retries.
 * Skipping database queries when no outbox work is pending prevents an
 * overly frequent cron schedule from keeping Neon compute awake.
 */
export const PLAN_NOTIFICATIONS_PENDING_KEY = "stimapulse:billing:notifications-pending";
export const PLAN_NOTIFICATIONS_FULL_RUN_KEY = "stimapulse:billing:last-full-dispatch";

const billingSignal = createWorkSignal({
  pendingKey: PLAN_NOTIFICATIONS_PENDING_KEY,
  fullRunKey: PLAN_NOTIFICATIONS_FULL_RUN_KEY,
  label: "plan-notifications",
});

export const markPlanNotificationsPending = billingSignal.markPending;
export const planNotificationsDecision = billingSignal.decide;
export const finishPlanNotifications = billingSignal.finish;
