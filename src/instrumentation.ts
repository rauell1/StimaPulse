import * as Sentry from "@sentry/nextjs";

export async function register() {
  const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return;

  if (process.env.NEXT_RUNTIME === "nodejs") {
    Sentry.init({
      dsn,
      // Cloudflare Workers nodejs_compat does not support runtime module hooks or
      // full OpenTelemetry setup; disable them to avoid cold-start CPU spikes and
      // diagnostics-channel warnings while keeping error capture active.
      enableRuntimeChannelInjection: false,
      enableOpenTelemetrySetup: false,
      tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0,
    });
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    Sentry.init({
      dsn,
      tracesSampleRate: 0,
    });
  }
}

export const onRequestError = Sentry.captureRequestError;
