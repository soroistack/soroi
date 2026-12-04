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
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.line },
      ]}
    >
      {columns.map((column, index) => (
        <View
          key={column.label}
          style={[
            styles.column,
            index > 0 && { borderLeftWidth: 1, borderLeftColor: colors.line },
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
  card: {
    flexDirection: "row",
    borderRadius: radius.panel,
    borderWidth: 1,
    paddingVertical: 14,
  },
  column: { flex: 1, paddingHorizontal: 14, gap: 4 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  amount: { fontFamily: fonts.monoMedium, fontSize: 20 },
});
