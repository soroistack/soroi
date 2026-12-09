import { analytics } from "@soroi/sdk/analytics";
import { createSoroi } from "@soroi/sdk/client";
import { errors } from "@soroi/sdk/errors";
import { registerBugReporter, telemetryConfig } from "@soroi/suite/telemetry";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// Notes is the suite's first app on the @soroi/sdk package: one public key for Errors and Analytics.
// Without a key it keeps the script tags from telemetryScripts.
export function startTelemetry() {
  const config = telemetryConfig("notes", SOROI_DOMAIN);
  if (!config?.publicKey) return;
  const soroi = createSoroi({
    publicKey: config.publicKey,
    environment: config.environment,
    use: [
      errors({ project: config.errorsProject, url: config.errorsUrl }),
      analytics({ site: config.analyticsSite, url: config.analyticsUrl }),
    ],
  });
  registerBugReporter(soroi.errors.sendReport);
}
