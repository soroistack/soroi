import type { LucideIcon } from "lucide-react";
import type { MessageKey } from "~/features/i18n/messages";
import {
  AppWindow,
  Archive,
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
  // A key in the locale files; t() gives the text.
  label: MessageKey;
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
    label: "nav.home",
    to: "/",
    icon: StackMapIcon,
    group: "main",
    mobilePrimary: true,
    keywords: ["overview", "dashboard", "server cards", "quick launch"],
  },
  {
    label: "nav.apps",
    to: "/apps",
    icon: AppWindow,
    group: "main",
    mobilePrimary: true,
    keywords: ["deploy", "deploys", "git", "github", "repo", "push"],
  },
  {
    label: "nav.servers",
    to: "/servers",
    icon: Server,
    group: "main",
    mobilePrimary: true,
    keywords: ["vm", "instance", "machine"],
  },
  {
    label: "nav.databases",
    to: "/databases",
    icon: Database,
    group: "main",
    mobilePrimary: true,
    keywords: ["postgres", "sql", "db"],
  },
  {
    label: "nav.domains",
    to: "/domains",
    icon: Globe,
    group: "main",
    keywords: ["dns", "records", "a record", "https"],
  },
  {
    label: "nav.approvals",
    to: "/approvals",
    icon: ShieldCheck,
    group: "main",
    badge: "pendingApprovals",
    keywords: ["pending", "plans", "approve", "agent", "mcp", "confirm"],
  },
  {
    label: "nav.sshKeys",
    to: "/ssh-keys",
    icon: KeyRound,
    group: "advanced",
    keywords: ["ssh", "public key", "access"],
  },
  {
    label: "nav.firewalls",
    to: "/firewalls",
    icon: ShieldHalf,
    group: "advanced",
    keywords: ["rules", "ports", "security"],
  },
  {
    label: "nav.vulnerabilities",
    to: "/vulnerabilities",
    icon: ShieldAlert,
    group: "advanced",
    keywords: ["cve", "security", "patch", "exploit", "updates"],
  },
  {
    label: "nav.buckets",
    to: "/buckets",
    icon: Archive,
    group: "advanced",
    bucketsOnly: true,
    keywords: ["s3", "object storage", "uploads", "files"],
  },
  {
    label: "nav.costs",
    to: "/costs",
    icon: Receipt,
    group: "account",
    keywords: ["billing", "price", "prices", "money", "invoice", "monthly"],
  },
  {
    label: "nav.audit",
    to: "/audit",
    icon: ScrollText,
    group: "account",
    keywords: ["events", "history", "activity"],
  },
  {
    label: "nav.settings",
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
