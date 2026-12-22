import type { LucideIcon } from "lucide-react";
import {
  Bot,
  Building2,
  FileUp,
  House,
  ShieldCheck,
  UserRound,
  UsersRound,
} from "lucide-react";

export type NavPath =
  | "/"
  | "/profile"
  | "/security"
  | "/agents"
  | "/workspace"
  | "/people"
  | "/import";

export const NAV_ITEMS: { to: NavPath; label: string; icon: LucideIcon }[] = [
  { to: "/", label: "Home", icon: House },
  { to: "/profile", label: "Profile", icon: UserRound },
  { to: "/security", label: "Security", icon: ShieldCheck },
  { to: "/agents", label: "MCP", icon: Bot },
  { to: "/workspace", label: "Workspace", icon: Building2 },
  { to: "/people", label: "People", icon: UsersRound },
  { to: "/import", label: "Import", icon: FileUp },
];
