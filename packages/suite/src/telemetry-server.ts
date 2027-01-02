// Server side of Soroi Monitor for Soroi's own apps. Import it only in server code.
// The SDK comes from source, so the app builds need no extra package build step.
import * as Errors from "../../sdk/src/errors/node";
import type { TelemetryAppId } from "./telemetry";
import { isRefusedRequest, telemetryConfig } from "./telemetry";

type BeforeSend = (event: Errors.SoroiEvent) => Errors.SoroiEvent;
type Reporter = (error: unknown, request?: Request, tags?: Record<string, string>) => void;

// Nitro bundles its plugins apart from the app's SSR code, so each side gets its own copy of this module.
// The copy that starts the SDK shares its reporter through globalThis.
const REPORTER = Symbol.for("soroi.serverErrors");
const shared = globalThis as { [REPORTER]?: Reporter };

// Call once when the server starts, from a nitro plugin. Off outside soroi.dev.
export function startServerErrors(app: TelemetryAppId, domain: string, scrub?: BeforeSend) {
  const config = telemetryConfig(app, domain);
  const beforeSend = (event: Errors.SoroiEvent, error?: unknown) => {
    if (isRefusedRequest(error)) return null;
    const clean = withoutQueryValues(event);
    return scrub ? scrub(clean) : clean;
  };
  if (config?.publicKey) {
    Errors.init({
      key: config.publicKey,
      project: config.errorsProject,
      url: config.errorsUrl,
      environment: config.environment,
      beforeSend,
    });
  } else if (config?.errorsDsn) {
    Errors.init({ dsn: config.errorsDsn, environment: config.environment, beforeSend });
  } else {
    return;
  }
  shared[REPORTER] = (error, request, tags) => Errors.captureException(error, { request, tags });
}

function withoutQueryValues(event: Errors.SoroiEvent): Errors.SoroiEvent {
  const clean = (text: string) => text.replace(/\nparams: [\s\S]*/, "");
  return {
    ...event,
    message: event.message && clean(event.message),
    exception: event.exception && {
      ...event.exception,
      message: clean(event.exception.message),
    },
    breadcrumbs: event.breadcrumbs.map((crumb) => ({ ...crumb, message: clean(crumb.message) })),
  };
}

export function reportServerError(error: unknown, request?: Request, tags?: Record<string, string>) {
  shared[REPORTER]?.(error, request, tags);
}
