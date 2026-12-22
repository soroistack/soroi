import type { Area } from "~/features/formulas/address";
import type { Window } from "~/features/grid/viewport";
import { memo } from "react";
import { StyleSheet, Text } from "react-native";
import { colName } from "~/features/formulas/address";
import { HEAD_H } from "~/features/grid/geometry";
import { fonts, useColors } from "~/features/theme/theme";

/** The column letters of the drawn columns. The picked columns get the brighter fill. */
export const ColumnHeads = memo(function ColumnHeads({
  win,
  edges,
  picked,
}: {
  win: Window;
  edges: number[];
  picked: Area;
}) {
  const colors = useColors();
  const heads = [];
  for (let col = win.c0; col <= win.c1; col++) {
    const on = col >= picked.left && col <= picked.right;
    heads.push(
      <Text
        key={col}
        style={[
          styles.head,
          {
            left: edges[col]!,
            width: edges[col + 1]! - edges[col]!,
            color: on ? colors.fg : colors.fgSubtle,
            backgroundColor: on ? colors.headPicked : undefined,
          },
        ]}
      >
        {colName(col)}
      </Text>,
    );
  }
  return <>{heads}</>;
});

const styles = StyleSheet.create({
  head: {
    position: "absolute",
    top: 0,
    height: HEAD_H,
    lineHeight: HEAD_H,
    textAlign: "center",
    fontFamily: fonts.medium,
    fontSize: 12,
  },
});
