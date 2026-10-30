import type { LucideIcon } from "lucide-react";
import {
  Archive,
  Bot,
  Boxes,
  Camera,
  CreditCard,
  Database,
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
  group: "main" | "compute" | "storage" | "network" | "account";
  // Shown in the mobile bottom bar. The rest live in the "More" sheet.
  mobilePrimary?: boolean;
  // Extra words the command palette matches.
  keywords?: string[];
  // A live count next to the label. NavLink picks the component.
  badge?: "pendingApprovals";
}

export const NAV_GROUP_LABELS: Record<NavItem["group"], string | null> = {
  main: null,
  compute: "Compute",
  storage: "Storage",
  network: "Network",
  account: "Account",
};

export const NAV_ITEMS: NavItem[] = [
  {
    label: "Overview",
    to: "/",
    icon: Orbit,
    group: "main",
    mobilePrimary: true,
    keywords: ["home", "dashboard", "globe"],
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
    label: "Servers",
    to: "/servers",
    icon: Server,
    group: "compute",
    mobilePrimary: true,
    keywords: ["vm", "instance", "machine"],
  },
  {
    label: "Load balancers",
    to: "/load-balancers",
    icon: Split,
    group: "compute",
    keywords: ["lb", "traffic"],
  },
  {
    label: "SSH keys",
    to: "/ssh-keys",
    icon: KeyRound,
    group: "compute",
    keywords: ["ssh", "public key", "access"],
  },
  {
    label: "Placement groups",
    to: "/placement-groups",
    icon: Boxes,
    group: "compute",
    keywords: ["spread", "anti-affinity", "hosts", "high availability"],
  },
  {
    label: "Databases",
    to: "/databases",
    icon: Database,
    group: "storage",
    mobilePrimary: true,
    keywords: ["postgres", "sql", "db"],
  },
  {
    label: "Volumes",
    to: "/volumes",
    icon: HardDrive,
    group: "storage",
    keywords: ["disk", "block storage"],
  },
  {
    label: "Snapshots",
    to: "/snapshots",
    icon: Camera,
    group: "storage",
    keywords: ["backup", "image", "restore", "rebuild"],
  },
  {
    label: "Storage boxes",
    to: "/storage-boxes",
    icon: Archive,
    group: "storage",
    keywords: ["sftp", "backup"],
  },
  {
    label: "Networks",
    to: "/networks",
    icon: Network,
    group: "network",
    keywords: ["private network", "vpc", "subnet"],
  },
  {
    label: "Firewalls",
    to: "/firewalls",
    icon: ShieldHalf,
    group: "network",
    keywords: ["rules", "ports", "security"],
  },
  {
    label: "IPs",
    to: "/ips",
    icon: Waypoints,
    group: "network",
    keywords: ["primary ip", "floating ip", "address"],
  },
  {
    label: "DNS",
    to: "/dns",
    icon: Globe,
    group: "network",
    keywords: ["zone", "records", "domain"],
  },
  {
    label: "Certificates",
    to: "/certificates",
    icon: LockKeyhole,
    group: "network",
    keywords: ["tls", "ssl", "https", "let's encrypt"],
  },
  {
    label: "Billing",
    to: "/billing",
    icon: CreditCard,
    group: "account",
    keywords: ["invoice", "card", "payment", "spend"],
  },
  {
    label: "Agents",
    to: "/agents",
    icon: Bot,
    group: "account",
    keywords: ["mcp", "claude", "cursor", "ai", "oauth", "connections"],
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
    keywords: ["profile", "password", "workspace"],
  },
];

export function isNavItemActive(item: NavItem, pathname: string) {
  if (item.to === "/") return pathname === "/";
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}
