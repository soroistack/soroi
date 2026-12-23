import type { LucideIcon } from "lucide-react";
import {
  AppWindow,
  Archive,
  Braces,
  Database,
  Globe,
  KeyRound,
  Orbit as StackMapIcon,
  Receipt,
  ScrollText,
  Server,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShieldHalf,
} from "lucide-react";

export interface NavItem {
  label: string;
  // Some targets have no route yet. NavLink casts `to` for the typed router.
  to: string;
  icon: LucideIcon;
  // main: the sidebar. advanced: the collapsed "Advanced" group. account: the account menu.
  group: "main" | "advanced" | "account";
  // Shown in the mobile bottom bar. The rest live in the "More" sheet.
  mobilePrimary?: boolean;
  // Extra words the command palette matches.
  keywords?: string[];
  // A live count next to the label. NavLink picks the component.
  badge?: "pendingApprovals";
  // Shown only when buckets.access allows it. The page itself says when it is not available.
  bucketsOnly?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: "Home",
    to: "/",
    icon: StackMapIcon,
    group: "main",
    mobilePrimary: true,
    keywords: ["overview", "dashboard", "server cards", "quick launch"],
  },
  {
    label: "Apps",
    to: "/apps",
    icon: AppWindow,
    group: "main",
    mobilePrimary: true,
    keywords: ["deploy", "deploys", "git", "github", "repo", "push"],
  },
  {
    label: "Servers",
    to: "/servers",
    icon: Server,
    group: "main",
    mobilePrimary: true,
    keywords: ["vm", "instance", "machine"],
  },
  {
    label: "Databases",
    to: "/databases",
    icon: Database,
    group: "main",
    mobilePrimary: true,
    keywords: ["postgres", "sql", "db"],
  },
  {
    label: "Domains",
    to: "/domains",
    icon: Globe,
    group: "main",
    keywords: ["dns", "records", "a record", "https"],
  },
  {
    label: "Approvals",
    to: "/approvals",
    icon: ShieldCheck,
    group: "main",
    badge: "pendingApprovals",
    keywords: ["pending", "plans", "approve", "agent", "mcp", "confirm"],
  },
  {
    label: "SDK keys",
    to: "/sdk-keys",
    icon: Braces,
    group: "main",
    keywords: ["sdk", "api key", "project key", "errors", "analytics", "email"],
  },
  {
    label: "SSH keys",
    to: "/ssh-keys",
    icon: KeyRound,
    group: "advanced",
    keywords: ["ssh", "public key", "access"],
  },
  {
    label: "Firewalls",
    to: "/firewalls",
    icon: ShieldHalf,
    group: "advanced",
    keywords: ["rules", "ports", "security"],
  },
  {
    label: "Vulnerabilities",
    to: "/vulnerabilities",
    icon: ShieldAlert,
    group: "advanced",
    keywords: ["cve", "security", "patch", "exploit", "updates"],
  },
  {
    label: "Buckets",
    to: "/buckets",
    icon: Archive,
    group: "advanced",
    bucketsOnly: true,
    keywords: ["s3", "object storage", "uploads", "files"],
  },
  {
    label: "Costs",
    to: "/costs",
    icon: Receipt,
    group: "account",
    keywords: ["billing", "price", "prices", "money", "invoice", "monthly"],
  },
  {
    label: "Audit log",
    to: "/audit",
    icon: ScrollText,
    group: "account",
    keywords: ["events", "history", "activity"],
  },
  {
    label: "Settings",
    to: "/settings",
    icon: Settings,
    group: "account",
    keywords: ["profile", "password", "workspace", "agents", "mcp", "ai"],
  },
];

export function navItemsIn(group: NavItem["group"]) {
  return NAV_ITEMS.filter((item) => item.group === group);
}

export function isNavItemActive(item: NavItem, pathname: string) {
  if (item.to === "/") return pathname === "/";
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}
