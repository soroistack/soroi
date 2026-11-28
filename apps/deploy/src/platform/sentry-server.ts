import * as Sentry from "@sentry/node";
import { TRPCError } from "@trpc/server";
import { env } from "~/platform/env";
import { scrubSentryEvent } from "~/platform/sentry-scrub";

// Server error reports, in production only. console.error calls become events, so background job failures are seen.
export function initServerSentry() {
  if (env.APP_ENV !== "production" || !env.SENTRY_DSN) return;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.APP_ENV,
    integrations: [Sentry.captureConsoleIntegration({ levels: ["error"] })],
    beforeSend(event, hint) {
      // Expected tRPC failures (NOT_FOUND, FORBIDDEN, validation) are not bugs.
      const error = hint.originalException;
      if (
        error instanceof TRPCError &&
        error.code !== "INTERNAL_SERVER_ERROR"
      ) {
        return null;
      }
      return scrubSentryEvent(event);
    },
    beforeBreadcrumb: (breadcrumb) => scrubSentryEvent(breadcrumb),
  });
}
