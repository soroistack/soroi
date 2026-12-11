import type { Area } from "~/features/formulas/address";
import { View } from "react-native";
import { ROW_H } from "~/features/grid/geometry";

/** A box over a cell or range, for the selection and the references of a formula. */
export function AreaBox({
  area,
  edges,
  color,
  fill,
  width,
  dashed = false,
}: {
  area: Area;
  edges: number[];
  color: string;
  fill?: string;
  width: number;
  dashed?: boolean;
}) {
  const left = edges[area.left] ?? 0;
  const right = edges[area.right + 1] ?? left;
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: left - 1,
        top: area.top * ROW_H - 1,
        width: right - left + 1,
        height: (area.bottom - area.top + 1) * ROW_H + 1,
        borderWidth: width,
        borderColor: color,
        borderStyle: dashed ? "dashed" : "solid",
        backgroundColor: fill,
      }}
    />
  );
}
