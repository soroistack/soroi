// Server-safe entry: no logos (they are Vite asset imports), so plain Node scripts can import it.
export type { SuiteApp, SuiteAppId } from "./apps";
export { desktopApps, desktopId, desktopSystems, isArchOnly, liveApps, suiteApp, suiteApps } from "./apps";
export { readPinnedApps } from "./pinned-apps";
export { markAppOpened, readFirstOpen } from "./opened-apps";
export { appRuns, suiteRuntime } from "./runtime";
export { appUrl, DESKTOP_URL, desktopPackageUrl, isLocal, siteUrl, STATUS_URL, suiteOrigins } from "./urls";
