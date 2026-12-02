// Server-safe entry: no logos (they are Vite asset imports), so plain Node scripts can import it.
export type { SuiteApp, SuiteAppId } from "./apps";
export { liveApps, suiteApp, suiteApps } from "./apps";
export { appUrl, DESKTOP_URL, isLocal, siteUrl, suiteOrigins } from "./urls";
