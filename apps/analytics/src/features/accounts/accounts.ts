import type { MemberColorId, SuiteAppId } from "@soroi/suite";

export interface Viewer {
  id: string;
  email: string;
  name: string;
  /** The active Soroi workspace. Sites and API tokens belong to it. Null until the user makes one. */
  workspaceId: string | null;
  workspaceName: string | null;
  /** Set only in the page shell, for the header avatar. */
  color?: MemberColorId | null;
  /** Set only in the page shell, for the app menu. */
  pinnedApps?: SuiteAppId[];
  firstOpen?: boolean;
}
