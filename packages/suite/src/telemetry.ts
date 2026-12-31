import type { SuiteAppId } from "./apps";
import { appUrl } from "./urls";

// Soroi Analytics and Soroi Monitor for Soroi's own apps.
export type TelemetryAppId = SuiteAppId | "site" | "games";

const PRODUCTION_DOMAIN = "soroi.dev";

// Site ids and DSNs are public: every browser sees them.
const analyticsSites: Partial<Record<TelemetryAppId, string>> = {
  site: "837ee3d0-9295-47ab-ad06-fd2a34bbbc0a",
  account: "c309fcb0-1bf5-4b51-8e62-4de7fdaf6d47",
  notes: "19dacdde-fcb5-40ed-968a-183d9213d55e",
  issues: "205c0e1a-9ef6-4656-8354-2bb528866f57",
  translate: "ed1d43df-397d-4b85-a0a6-1ed4da12c36c",
  secrets: "008449e3-3c73-4460-95dd-71529e0764bf",
  analytics: "28617761-f878-4b2a-bafd-79e67313576e",
  monitor: "3e759a7e-7adb-4160-b0ea-450b713d2ced",
  design: "1ad58bb9-2e1f-4f7e-8b6a-04688abeb650",
  git: "ccc48ddc-6864-4251-ab54-9d6b4e7d8cbf",
  posts: "a340ea67-f436-4d9d-bb46-a8c903726dfd",
};

// Monitor's own project keeps its old id, "soroi-errors": the id is data in Monitor, not a name in the code.
const errorsDsns: Partial<Record<TelemetryAppId, string>> = {
  site: "https://91352a5b101ba82c7321f4cb353fb0a9@monitor.soroi.dev/soroi-site",
  account: "https://cc3c56663109f1576fecb9f27415c8d0@monitor.soroi.dev/soroi-account",
  notes: "https://37a1d45f94e6ceeecfa308e489652f53@monitor.soroi.dev/soroi-notes",
  issues: "https://9b5124f10f4b20325286ac381d4defd9@monitor.soroi.dev/soroi-issues",
  translate: "https://24e9eac1ff35455435a16684b1ffb69b@monitor.soroi.dev/soroi-translate",
  secrets: "https://7c9d253183a1f5c25478b443a1710ab9@monitor.soroi.dev/soroi-secrets",
  analytics: "https://253077e9dc7e6db26a734a73e68391f6@monitor.soroi.dev/soroi-analytics",
  monitor: "https://1498ffcf12c7ddc0f567eb7eeb3ce893@monitor.soroi.dev/soroi-errors",
  design: "https://e72ee0b67ba97d64563f4053651d50df@monitor.soroi.dev/soroi-design",
  git: "https://4ef47cd1783e03dbf9ebcaf04c3c0b71@monitor.soroi.dev/soroi-git",
  posts: "https://830e41fe24f9de83523b3e0a48213fe5@monitor.soroi.dev/soroi-posts",
  chat: "https://3f6d4e2d18352d4435d74eb30d0c0c06@monitor.soroi.dev/soroi-chat",
  files: "https://70103477fbcb56881f2b558c3b125664@monitor.soroi.dev/soroi-files",
};

// Soroi project keys (public, Errors + Analytics) of the Kaarel workspace. Apps with a key report
// through @soroi/sdk (telemetry-client in the browser, telemetry-server on the server) instead of the
// script tags. They keep their DSN project and site id, so the history stays in one place.
const projectKeys: Partial<Record<TelemetryAppId, string>> = {
  site: "pk_8b2b61495e0b166bc9eada2a4c9888a0",
  account: "pk_96314fb2c3a14034da5296e3900a7570",
  notes: "pk_95c65e6964caefe0f3716b15c548a8dd",
  issues: "pk_954a2a89369970f8412eecc5a754eb04",
  translate: "pk_bdbfce3c588d7fdda12e653096ad5787",
  secrets: "pk_db01ea612c32cbe34beca4cf8e67bc58",
  analytics: "pk_8dda87c3030f72ef8eb94f0a452549b6",
  monitor: "pk_71dcd43f7dfe8f1885709191a98ee6d4",
  design: "pk_085c599fe8de0b0601de69b3f6aa8a5a",
  git: "pk_5cceaad72db508dff571e207c670a637",
  posts: "pk_fa7cc3ab8ff41a3e3ed11bba74238a5b",
  // No DSN or site id: the key makes its own Monitor project and Analytics site on the first event.
  calendar: "pk_8f86b9593fa07e2d510c24080dba391e",
  docs: "pk_6e92036c4471b467873d23562ed2583a",
  sheets: "pk_136ad2f1297b3e7c786795c94c208a29",
  split: "pk_d94d6f319d83bdf2a50695a14819a7ba",
  photos: "pk_f8b87ae8b08117ec112b69f2ee177a30",
  map: "pk_6114364ea143201d50ff4d6a2ab8b6ca",
  time: "pk_650d353610c0e45acd1c9d55b5fc3f0d",
  chat: "pk_9aecca98e2a85eb066441ae5997505be",
  files: "pk_f822b53bc27a9349127a59e1c0cfde23",
  support: "pk_77ea300859149a680e1e28e6bb2d4ce4",
  meet: "pk_9e7e615e4634ff7ec1eacadd9084cb73",
  pdf: "pk_988f89c6288036cbe66221505c9f99db",
  apis: "pk_1723623edbb2b54fcb378d19023f3036",
  send: "pk_f554214e54eb32a961f9c7cf2977d577",
  games: "pk_262d910151f6adc6c035d09f6d2f16d0",
  deploy: "pk_1ba815e51d75f1c2efef7eca533f412c",
};

export type TelemetryConfig = {
  analyticsSite?: string;
  errorsDsn?: string;
  // With a public key, the app boots the @soroi/sdk package and gets no script tags.
  publicKey?: string;
  // The Monitor project id from the DSN, so the key keeps reporting to the same project.
  errorsProject?: string;
  errorsUrl: string;
  analyticsUrl: string;
  issuesUrl: string;
  environment: string;
  analyticsScript: string;
  errorsScript: string;
};

// import.meta.env is missing in plain Node scripts (migrations, seeds).
const viteEnv = import.meta.env as
  | {
      VITE_SOROI_ANALYTICS_SITE?: string;
      VITE_SOROI_MONITOR_DSN?: string;
      VITE_SOROI_PUBLIC_KEY?: string;
    }
  | undefined;

// Only the apps on soroi.dev report. Local dev and self-hosted copies send nothing,
// unless VITE_SOROI_ANALYTICS_SITE, VITE_SOROI_MONITOR_DSN or VITE_SOROI_PUBLIC_KEY is set for a local test.
export function telemetryConfig(app: TelemetryAppId, domain: string): TelemetryConfig | null {
  const production = domain === PRODUCTION_DOMAIN;
  const analyticsSite =
    viteEnv?.VITE_SOROI_ANALYTICS_SITE || (production ? analyticsSites[app] : undefined);
  const errorsDsn = viteEnv?.VITE_SOROI_MONITOR_DSN || (production ? errorsDsns[app] : undefined);
  const publicKey = viteEnv?.VITE_SOROI_PUBLIC_KEY || (production ? projectKeys[app] : undefined);
  if (!analyticsSite && !errorsDsn && !publicKey) return null;
  return {
    analyticsSite,
    errorsDsn,
    publicKey,
    errorsProject: errorsDsn ? /\/([\w-]+)\/?$/.exec(errorsDsn)?.[1] : undefined,
    errorsUrl: appUrl("monitor", domain, ""),
    analyticsUrl: appUrl("analytics", domain, ""),
    issuesUrl: appUrl("issues", domain, ""),
    environment: production ? "production" : "development",
    analyticsScript: appUrl("analytics", domain, "/script.js"),
    errorsScript: appUrl("monitor", domain, "/monitor.js"),
  };
}

// <script> entries for a TanStack root route's head().
export function telemetryScripts(app: TelemetryAppId, domain: string) {
  const config = telemetryConfig(app, domain);
  if (!config || config.publicKey) return [];
  const scripts: Record<string, string | boolean>[] = [];
  if (config.errorsDsn) {
    scripts.push({
      src: config.errorsScript,
      defer: true,
      "data-dsn": config.errorsDsn,
      "data-environment": config.environment,
    });
  }
  if (config.analyticsSite) {
    scripts.push({ src: config.analyticsScript, defer: true, "data-site": config.analyticsSite });
  }
  return scripts;
}

export type FeedbackKind = "bug" | "idea";
export type Feedback = { kind: FeedbackKind; message: string; email?: string };

type MonitorGlobal = { sendReport?: (report: { message: string; email?: string }) => Promise<boolean> };
type FeedbackSender = (feedback: Feedback) => Promise<boolean>;

const FEEDBACK_SENDER = Symbol.for("soroi.feedbackSender");

// Apps with a project key hand their feedback.send here (telemetry-client.ts).
export function registerFeedbackSender(sender: FeedbackSender) {
  (globalThis as { [FEEDBACK_SENDER]?: FeedbackSender })[FEEDBACK_SENDER] = sender;
}

// Sends the "Send feedback" form to Soroi Issues. Returns false when it fails.
// Apps with only a DSN have no key for Issues, so their bug reports still go to Soroi Monitor.
export async function sendFeedback(
  app: TelemetryAppId,
  domain: string,
  feedback: Feedback,
): Promise<boolean> {
  const registered = (globalThis as { [FEEDBACK_SENDER]?: FeedbackSender })[FEEDBACK_SENDER];
  if (registered) return registered(feedback);
  const report = { message: feedback.message, email: feedback.email };
  // The script-tag SDK adds breadcrumbs and the last error event, so the report links to it.
  const monitor = (globalThis as { SoroiMonitor?: MonitorGlobal }).SoroiMonitor;
  if (monitor?.sendReport) return monitor.sendReport(report);
  // Without the script (blocked or not loaded yet), post the report alone.
  const dsn = telemetryConfig(app, domain)?.errorsDsn;
  const match = dsn ? /^(https?):\/\/([^@/]+)@([^/]+)\/([\w-]+)\/?$/.exec(dsn) : null;
  if (!match) return false;
  const [, scheme, key, host, project] = match;
  try {
    const response = await fetch(`${scheme}://${host}/api/${project}/reports?key=${key}`, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({
        message: report.message,
        email: report.email || undefined,
        environment: telemetryConfig(app, domain)?.environment,
        platform: "javascript",
        tags: { app, url: location.pathname },
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

// What people can send from the app's menu. Ideas need a project key: only Soroi Issues takes them.
export function feedbackKinds(app: TelemetryAppId, domain: string): FeedbackKind[] {
  const config = telemetryConfig(app, domain);
  if (config?.publicKey) return ["bug", "idea"];
  return config?.errorsDsn ? ["bug"] : [];
}
