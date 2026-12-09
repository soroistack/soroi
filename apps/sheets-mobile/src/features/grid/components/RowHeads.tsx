import type { Area } from "~/features/formulas/address";
import type { Window } from "~/features/grid/viewport";
import { memo } from "react";
import { StyleSheet, Text } from "react-native";
import { HEAD_W, ROW_H } from "~/features/grid/geometry";
import { fonts, useColors } from "~/features/theme/theme";

/** The row numbers of the drawn rows. The picked rows get the brighter fill. */
export const RowHeads = memo(function RowHeads({
  win,
  picked,
}: {
  win: Window;
  picked: Area;
}) {
  const colors = useColors();
  const heads = [];
  for (let row = win.r0; row <= win.r1; row++) {
    const on = row >= picked.top && row <= picked.bottom;
    heads.push(
      <Text
        key={row}
        style={[
          styles.head,
          {
            top: row * ROW_H,
            color: on ? colors.fg : colors.fgSubtle,
            backgroundColor: on ? colors.headPicked : undefined,
          },
        ]}
      >
        {row + 1}
      </Text>,
    );
  }
  return <>{heads}</>;
});

const styles = StyleSheet.create({
  head: {
    position: "absolute",
    left: 0,
    width: HEAD_W,
    height: ROW_H,
    lineHeight: ROW_H,
    textAlign: "center",
    fontFamily: fonts.mono,
    fontSize: 11,
  },
});
