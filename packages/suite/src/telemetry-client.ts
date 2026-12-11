// Browser side of Soroi Errors and Analytics for Soroi's own apps, through @soroi/sdk.
// Call it from the app's client entry, before React hydrates.
// The SDK comes from source, so the app builds need no extra package build step.
import { analytics } from "../../sdk/src/analytics/index";
import { createSoroi } from "../../sdk/src/client";
import { errors } from "../../sdk/src/errors/browser";
import type { TelemetryAppId } from "./telemetry";
import { registerBugReporter, telemetryConfig } from "./telemetry";

// Without a project key the app keeps the script tags from telemetryScripts, so this does nothing.
export function startTelemetry(app: TelemetryAppId, domain: string) {
  const config = telemetryConfig(app, domain);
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
