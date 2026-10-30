import * as Sentry from "@sentry/react";
import { createIsomorphicFn } from "@tanstack/react-start";
import { env } from "~/platform/env";
import { scrubSentryEvent } from "~/platform/sentry-scrub";

// Browser error reports, in production only. The server has its own init (sentry-server.ts).
export const initClientSentry = createIsomorphicFn().client(() => {
  if (env.VITE_APP_ENV !== "production" || !env.VITE_SENTRY_DSN) return;
  Sentry.init({
    dsn: env.VITE_SENTRY_DSN,
    environment: env.VITE_APP_ENV,
    integrations: [Sentry.captureConsoleIntegration({ levels: ["error"] })],
    beforeSend: (event) => scrubSentryEvent(event),
    beforeBreadcrumb: (breadcrumb) => scrubSentryEvent(breadcrumb),
  });
});
