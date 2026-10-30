import type { LucideIcon } from "lucide-react";
import {
  AppWindow,
  Archive,
  Bot,
  Boxes,
  Camera,
  CreditCard,
  Database,
  Disc3,
  Globe,
  HardDrive,
  KeyRound,
  LockKeyhole,
  Network,
  Orbit,
  ScrollText,
  Server,
  Settings,
  ShieldCheck,
  ShieldHalf,
  Split,
  Waypoints,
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
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: "Home",
    to: "/",
    icon: Orbit,
    group: "main",
    mobilePrimary: true,
    keywords: ["overview", "dashboard", "orbit map", "quick launch"],
  },
  {
    label: "Apps",
    to: "/apps",
    icon: AppWindow,
    group: "main",
    mobilePrimary: true,
    keywords: ["deploy", "deploys", "git", "github", "gitlab", "repo", "push"],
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
    keywords: ["dns", "zone", "records", "nameservers"],
  },
  {
    label: "Storage",
    to: "/storage",
    icon: HardDrive,
    group: "main",
    keywords: ["disk", "files", "backup", "volume", "storage box"],
  },
  {
    label: "Billing",
    to: "/billing",
    icon: CreditCard,
    group: "main",
    keywords: ["invoice", "card", "payment", "spend"],
  },
  {
    label: "Approvals",
    to: "/approvals",
    icon: ShieldCheck,
    group: "main",
    badge: "pendingApprovals",
    keywords: ["pending", "plans", "approve", "agent", "confirm"],
  },
  {
    label: "SSH keys",
    to: "/ssh-keys",
    icon: KeyRound,
    group: "advanced",
    keywords: ["ssh", "public key", "access"],
  },
  {
    label: "Volumes",
    to: "/volumes",
    icon: Disc3,
    group: "advanced",
    keywords: ["disk", "block storage", "extra disk"],
  },
  {
    label: "Snapshots",
    to: "/snapshots",
    icon: Camera,
    group: "advanced",
    keywords: ["backup", "image", "restore", "rebuild"],
  },
  {
    label: "Placement groups",
    to: "/placement-groups",
    icon: Boxes,
    group: "advanced",
    keywords: ["spread", "anti-affinity", "hosts", "high availability"],
  },
  {
    label: "Networks",
    to: "/networks",
    icon: Network,
    group: "advanced",
    keywords: ["private network", "vpc", "subnet"],
  },
  {
    label: "Firewalls",
    to: "/firewalls",
    icon: ShieldHalf,
    group: "advanced",
    keywords: ["rules", "ports", "security"],
  },
  {
    label: "IPs",
    to: "/ips",
    icon: Waypoints,
    group: "advanced",
    keywords: ["primary ip", "floating ip", "address"],
  },
  {
    label: "Load balancers",
    to: "/load-balancers",
    icon: Split,
    group: "advanced",
    keywords: ["lb", "traffic"],
  },
  {
    label: "Certificates",
    to: "/certificates",
    icon: LockKeyhole,
    group: "advanced",
    keywords: ["tls", "ssl", "https", "let's encrypt"],
  },
  {
    label: "Storage boxes",
    to: "/storage-boxes",
    icon: Archive,
    group: "advanced",
    keywords: ["sftp", "backup", "file storage"],
  },
  {
    label: "Audit log",
    to: "/audit",
    icon: ScrollText,
    group: "account",
    keywords: ["events", "history", "activity"],
  },
  {
    label: "Agents",
    to: "/agents",
    icon: Bot,
    group: "account",
    keywords: ["mcp", "claude", "cursor", "ai", "oauth", "connections"],
  },
  {
    label: "Settings",
    to: "/settings",
    icon: Settings,
    group: "account",
    keywords: ["profile", "password", "workspace"],
  },
];

export function navItemsIn(group: NavItem["group"]) {
  return NAV_ITEMS.filter((item) => item.group === group);
}

export function isNavItemActive(item: NavItem, pathname: string) {
  if (item.to === "/") return pathname === "/";
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}
