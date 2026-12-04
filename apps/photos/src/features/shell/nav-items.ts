import type { LucideIcon } from "lucide-react";
import { Images, Library, Lock, MapPinned, Trash2 } from "lucide-react";

export const NAV_ITEMS: {
  to: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}[] = [
  { to: "/", label: "Photos", icon: Images, exact: true },
  { to: "/albums", label: "Albums", icon: Library },
  { to: "/map", label: "Map", icon: MapPinned },
  { to: "/private", label: "Private", icon: Lock },
  { to: "/trash", label: "Trash", icon: Trash2 },
];
