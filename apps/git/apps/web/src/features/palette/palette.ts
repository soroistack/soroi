import type { SuiteAppId } from "@soroi/suite/urls";
import type { Viewer } from "~/features/accounts/accounts";
import type { RepoHeader } from "~/features/browse/browse";
import type { Workspace } from "~/features/workspaces/workspaces";

export type PaletteMode = "commands" | "files" | "refs" | "code";

export interface CodeMatch {
  path: string;
  line: number;
  text: string;
}

// What the palette knows about the page it opens on.
export interface PaletteContext {
  viewer: Viewer | null;
  workspaces: Workspace[];
  pinnedApps: SuiteAppId[];
  repo: (RepoHeader & { ref: string }) | null;
  view: { kind: "blob" | "tree" | "other"; path: string; lines: number };
}

export interface PaletteActions {
  go: (href: string) => void;
  open: (mode: PaletteMode, query?: string) => void;
  showAllApps: () => void;
  cycleTheme: () => void;
  logOut: () => void;
}

export interface PaletteItem {
  id: string;
  label: string;
  group: string;
  hint?: string;
  detail?: string;
  mono?: boolean;
  keepsOpen?: boolean;
  run: () => void;
}
