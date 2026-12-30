import * as Sentry from "@sentry/browser";

let initialized = false;

export function initSentry() {
  if (initialized || typeof window === "undefined") return;
  const dsn = import.meta.env["VITE_SENTRY_DSN"];
  if (!dsn) return;
  initialized = true;
  Sentry.init({
    dsn,
    integrations: [Sentry.browserTracingIntegration(), Sentry.replayIntegration()],
    tracesSampleRate: 0.2,
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
    release: typeof __EMBER_VERSION__ === "string" ? __EMBER_VERSION__ : undefined,
  });
}

export function captureSentryException(error: unknown) {
  if (!initialized) return;
  Sentry.captureException(error);
}
