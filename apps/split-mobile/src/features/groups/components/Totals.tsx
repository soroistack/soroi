import type { GroupSummary } from "~/features/api/types";
import { StyleSheet, Text, View } from "react-native";
import { formatMoney } from "~/features/money/amount";
import { fonts, radius, useColors } from "~/features/theme/theme";

// What the viewer is owed and owes across groups. Owed and owe stay apart, one line per currency.
function sums(groups: GroupSummary[], sign: 1 | -1) {
  const total = new Map<string, number>();
  for (const group of groups) {
    if (group.myNet === null || Math.sign(group.myNet) !== sign) continue;
    total.set(
      group.currency,
      (total.get(group.currency) ?? 0) + Math.abs(group.myNet),
    );
  }
  return [...total].map(([currency, minor]) => formatMoney(minor, currency));
}

export function Totals({ groups }: { groups: GroupSummary[] }) {
  const colors = useColors();
  const columns = [
    { label: "You are owed", lines: sums(groups, 1), color: colors.add },
    { label: "You owe", lines: sums(groups, -1), color: colors.del },
  ];
  return (
    <View style={styles.row}>
      {columns.map((column) => (
        <View
          key={column.label}
          style={[
            styles.box,
            { backgroundColor: colors.surface, borderColor: colors.line },
          ]}
        >
          <Text style={[styles.label, { color: colors.fgMuted }]}>
            {column.label}
          </Text>
          {column.lines.length ? (
            column.lines.map((line) => (
              <Text key={line} style={[styles.amount, { color: column.color }]}>
                {line}
              </Text>
            ))
          ) : (
            <Text style={[styles.amount, { color: colors.fgSubtle }]}>
              Nothing
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 10, marginBottom: 20 },
  box: {
    flex: 1,
    borderRadius: radius.panel,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 4,
  },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  amount: {
    fontFamily: fonts.display,
    fontSize: 18,
    fontVariant: ["tabular-nums"],
  },
});
