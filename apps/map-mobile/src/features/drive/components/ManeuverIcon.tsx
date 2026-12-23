import type { ManeuverType } from "@soroi/map-nav";
import type { ComponentProps } from "react";
import { MaterialCommunityIcons } from "@expo/vector-icons";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

const ICONS: Record<ManeuverType, IconName> = {
  depart: "navigation-variant",
  continue: "arrow-up",
  "slight-left": "arrow-top-left",
  left: "arrow-left-top",
  "sharp-left": "arrow-left-bottom",
  "slight-right": "arrow-top-right",
  right: "arrow-right-top",
  "sharp-right": "arrow-right-bottom",
  "keep-left": "arrow-top-left",
  "keep-right": "arrow-top-right",
  uturn: "arrow-u-left-top",
  roundabout: "rotate-right",
  arrive: "flag-checkered",
};

export function ManeuverIcon({
  type,
  size,
  color,
}: {
  type: ManeuverType;
  size: number;
  color: string;
}) {
  return (
    <MaterialCommunityIcons name={ICONS[type]} size={size} color={color} />
  );
}
