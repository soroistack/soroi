// Browser side of Soroi Monitor and Analytics for Soroi's own apps, through @soroi/sdk.
// Call it from the app's client entry, before React hydrates.
// The SDK comes from source, so the app builds need no extra package build step.
import { analytics } from "../../sdk/src/analytics/index";
import { createSoroi } from "../../sdk/src/client";
import type { SoroiEvent } from "../../sdk/src/errors/browser";
import { errors } from "../../sdk/src/errors/browser";
import { feedback } from "../../sdk/src/feedback/index";
import type { TelemetryAppId } from "./telemetry";
import { isRefusedRequest, registerFeedbackSender, telemetryConfig } from "./telemetry";

// Without a project key the app keeps the script tags from telemetryScripts, so this does nothing.
export function startTelemetry(
  app: TelemetryAppId,
  domain: string,
  beforeSend?: (event: SoroiEvent) => SoroiEvent,
) {
  reloadOnNewBuild();
  const config = telemetryConfig(app, domain);
  if (!config?.publicKey) return;
  const soroi = createSoroi({
    publicKey: config.publicKey,
    environment: config.environment,
    use: [
      errors({
        project: config.errorsProject,
        url: config.errorsUrl,
        beforeSend: (event, error) =>
          isRefusedRequest(error) ? null : beforeSend ? beforeSend(event) : event,
      }),
      analytics({ site: config.analyticsSite, url: config.analyticsUrl }),
      feedback({ url: config.issuesUrl }),
    ],
  });
  registerFeedbackSender(soroi.feedback.send);
}

// After a deploy, an open tab asks for code chunks that the new build no longer has. A reload loads the new build.
// At most one reload in 10 seconds, so a broken build shows its error and does not reload forever.
function reloadOnNewBuild() {
  window.addEventListener("vite:preloadError", (event) => {
    const last = Number(sessionStorage.getItem("soroi.reloadedForBuild"));
    if (Date.now() - last < 10_000) return;
    sessionStorage.setItem("soroi.reloadedForBuild", String(Date.now()));
    event.preventDefault();
    window.location.reload();
  });
}
