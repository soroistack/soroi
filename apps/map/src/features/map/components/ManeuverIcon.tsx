import type { ManeuverType } from "@soroi/map-nav";
import type { LucideIcon } from "lucide-react";
import {
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  Navigation,
  RotateCcw,
  RotateCw,
} from "lucide-react";

const ICONS: Record<ManeuverType, LucideIcon> = {
  depart: Navigation,
  continue: ArrowUp,
  "slight-left": ArrowUpLeft,
  left: CornerUpLeft,
  "sharp-left": CornerUpLeft,
  "slight-right": ArrowUpRight,
  right: CornerUpRight,
  "sharp-right": CornerUpRight,
  "keep-left": ArrowUpLeft,
  "keep-right": ArrowUpRight,
  uturn: RotateCcw,
  roundabout: RotateCw,
  arrive: Flag,
};

export function ManeuverIcon({
  type,
  className,
}: {
  type: ManeuverType;
  className?: string;
}) {
  const Icon = ICONS[type];
  return <Icon className={className} aria-hidden />;
}
