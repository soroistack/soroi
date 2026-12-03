import type { LucideIcon } from "lucide-react";
import { Heart, Images, Library, MapPinned, Trash2 } from "lucide-react";

export const NAV_ITEMS: {
  to: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}[] = [
  { to: "/", label: "Photos", icon: Images, exact: true },
  { to: "/albums", label: "Albums", icon: Library },
  { to: "/map", label: "Map", icon: MapPinned },
  { to: "/favorites", label: "Favorites", icon: Heart },
  { to: "/trash", label: "Trash", icon: Trash2 },
];
