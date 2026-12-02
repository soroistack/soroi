// Data shared by every Soroi app. The React parts (switchers, header) live in @soroi/ui.
export type { SuiteApp, SuiteAppId } from "./apps";
export { liveApps, suiteApp, suiteApps } from "./apps";
export { appUrl, DESKTOP_URL, siteUrl, suiteOrigins } from "./urls";
export { appLogos, soroiLogo } from "./logos";
export type { SuiteLink } from "./links";
export { suiteLinks } from "./links";
export type { SuiteWorkspace } from "./workspaces";
export type { MemberColorId, MemberColorSource } from "./member-colors";
export {
  assignMemberColors,
  isMemberColor,
  memberColors,
  memberHue,
} from "./member-colors";
