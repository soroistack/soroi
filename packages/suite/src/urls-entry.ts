// Server-safe entry: no logos (they are Vite asset imports), so plain Node scripts can import it.
export type { SuiteApp, SuiteAppId } from "./apps";
export { desktopApps, liveApps, suiteApp, suiteApps } from "./apps";
export { readPinnedApps } from "./pinned-apps";
export { appRuns, suiteRuntime } from "./runtime";
export { appUrl, DESKTOP_URL, desktopAppUrl, isLocal, siteUrl, STATUS_URL, suiteOrigins } from "./urls";
