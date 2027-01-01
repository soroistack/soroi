// Data shared by every Soroi app. The React parts (switchers, header) live in @soroi/ui.
export type { AttachItem, AttachListing } from "./attach-listing";
export type { SuiteApp, SuiteAppId } from "./apps";
export { accountDatabaseRole, desktopApps, desktopId, desktopSystems, isArchOnly, liveApps, suiteApp, suiteApps } from "./apps";
export type { SuiteRuntime } from "./runtime";
export { appRuns, suiteRuntime, suiteRuntimeScript } from "./runtime";
export { appUrl, DESKTOP_URL, desktopPackageUrl, MCP_URL, siteUrl, STATUS_URL, suiteOrigins } from "./urls";
export { appLogos, soroiLogo } from "./logos";
export type { SuiteLink } from "./links";
export { suiteLinks } from "./links";
export { readExtraEmails } from "./extra-emails";
export { readPinnedApps, splitPinnedApps } from "./pinned-apps";
export { markAppOpened, readFirstOpen } from "./opened-apps";
export type { SuiteWorkspace } from "./workspaces";
export type {
  ColoredMember,
  MemberColorId,
  MemberColorSource,
} from "./member-colors";
export {
  assignMemberColors,
  colorsOfMembers,
  isMemberColor,
  memberColors,
  memberHue,
  viewerColor,
} from "./member-colors";
export type { TimeFormat } from "./time-format";
export { timeFormatOf, timeFormats } from "./time-format";
