import type { SuiteAppId } from "./apps";
import { liveApps } from "./apps";

// The domain and the app list are run-time settings, so one public image fits every self-hosted suite.
// The server reads SOROI_DOMAIN and SOROI_APPS when it starts. suiteRuntimeScript copies them into
// the page head, and that script runs before the app bundle.

export type SuiteRuntime = {
  domain: string;
  // The app ids from SOROI_APPS. Null when it is not set: soroi.dev and local dev.
  apps: string[] | null;
};

declare global {
  interface Window {
    __SOROI__?: SuiteRuntime;
  }
}

// import.meta.env is missing in plain Node scripts (migrations, seeds). Images built before the
// run-time setting still carry VITE_SOROI_DOMAIN.
const viteEnv = import.meta.env as { VITE_SOROI_DOMAIN?: string } | undefined;

// globalThis.process, so Vite does not replace it in the browser bundle.
const serverEnv = (globalThis as { process?: { env: Record<string, string | undefined> } })
  .process?.env;

function parseApps(value: string | undefined): string[] | null {
  const apps = value
    ?.split(",")
    .map((app) => app.trim())
    .filter(Boolean);
  return apps?.length ? apps : null;
}

function readRuntime(): SuiteRuntime {
  if (typeof window !== "undefined" && window.__SOROI__) return window.__SOROI__;
  return {
    domain: serverEnv?.SOROI_DOMAIN || viteEnv?.VITE_SOROI_DOMAIN || "soroi.localhost",
    apps: parseApps(serverEnv?.SOROI_APPS),
  };
}

export const suiteRuntime: SuiteRuntime = readRuntime();

/** Whether the app switcher and Account's MCP list the app. A self-hosted suite lists its apps in SOROI_APPS. */
export function appRuns(id: SuiteAppId, local: boolean): boolean {
  if (suiteRuntime.apps) return suiteRuntime.apps.includes(id);
  return local || liveApps.has(id);
}

/** The <script> entry for a TanStack root route's head(). Put it first. */
export function suiteRuntimeScript() {
  const json = JSON.stringify(suiteRuntime).replace(/</g, "\\u003c");
  return { children: `window.__SOROI__=${json}` };
}
