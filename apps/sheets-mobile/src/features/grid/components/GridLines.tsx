import type { Window } from "~/features/grid/viewport";
import { memo } from "react";
import { View } from "react-native";
import { ROW_H } from "~/features/grid/geometry";

/** The cell lines of the drawn rows and columns, one view per line instead of one per cell. */
export const GridLines = memo(function GridLines({
  win,
  edges,
  color,
}: {
  win: Window;
  edges: number[];
  color: string;
}) {
  const left = edges[win.c0]!;
  const right = edges[win.c1 + 1]!;
  const top = win.r0 * ROW_H;
  const bottom = (win.r1 + 1) * ROW_H;
  const lines = [];
  for (let row = win.r0; row <= win.r1 + 1; row++) {
    lines.push(
      <View
        key={`r${row}`}
        style={{
          position: "absolute",
          left,
          top: row * ROW_H - 0.5,
          width: right - left,
          height: 1,
          backgroundColor: color,
        }}
      />,
    );
  }
  for (let col = win.c0; col <= win.c1 + 1; col++) {
    lines.push(
      <View
        key={`c${col}`}
        style={{
          position: "absolute",
          left: edges[col]! - 0.5,
          top,
          width: 1,
          height: bottom - top,
          backgroundColor: color,
        }}
      />,
    );
  }
  return <>{lines}</>;
});
