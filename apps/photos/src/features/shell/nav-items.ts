import type { LucideIcon } from "lucide-react";
import { Images, Library, Lock, MapPinned, Trash2 } from "lucide-react";

type NavItem = { to: string; label: string; icon: LucideIcon; exact?: boolean };

export const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Photos", icon: Images, exact: true },
  { to: "/albums", label: "Albums", icon: Library },
  { to: "/map", label: "Map", icon: MapPinned },
];

// No tab in the header. ⌘K finds them, and the Albums page links to the trash.
export const HIDDEN_PAGES: NavItem[] = [
  { to: "/trash", label: "Trash", icon: Trash2 },
  { to: "/private", label: "Private", icon: Lock },
];
