import type { MemberColorId, SuiteAppId } from "@soroi/suite";
import type { Role } from "~/features/workspaces/workspaces";

export interface Viewer {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  color?: MemberColorId | null;
  /** Set only in the page shell, for the app menu. */
  pinnedApps?: SuiteAppId[];
  firstOpen?: boolean;
}

export interface WorkspaceRef {
  id: string;
  name: string;
  role: Role;
}

export function displayName(user: Pick<Viewer, "name" | "email">) {
  const name = user.name?.trim();
  if (name) return name;
  const [local] = user.email.split("@");
  return local === undefined || local === "" ? user.email : local;
}

export function initials(user: Pick<Viewer, "name" | "email">) {
  const parts = displayName(user).split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1
      ? `${parts[0]?.charAt(0) ?? ""}${parts.at(-1)?.charAt(0) ?? ""}`
      : displayName(user).slice(0, 2);
  return letters.toUpperCase();
}
