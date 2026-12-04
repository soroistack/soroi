import type { GroupData } from "~/features/api/types";
import { StyleSheet, Text, View } from "react-native";
import { formatMoney } from "~/features/money/amount";
import { fonts, useColors } from "~/features/theme/theme";
import { Card } from "~/features/ui/components/Card";

export function BalanceCard({ group }: { group: GroupData }) {
  const colors = useColors();
  const people = new Map(group.people.map((person) => [person.id, person]));
  const widest = Math.max(1, ...group.balances.map((row) => Math.abs(row.net)));

  return (
    <Card title="Balances">
      {group.balances.map((row) => {
        const person = people.get(row.personId);
        const color =
          row.net > 0 ? colors.add : row.net < 0 ? colors.del : colors.fgSubtle;
        return (
          <View key={row.personId} style={styles.row}>
            <View style={styles.line}>
              <Text
                numberOfLines={1}
                style={[styles.name, { color: colors.fg }]}
              >
                {person?.isYou ? "You" : (person?.name ?? "Someone")}
              </Text>
              <Text style={[styles.amount, { color }]}>
                {row.net > 0 ? "+" : row.net < 0 ? "−" : ""}
                {formatMoney(Math.abs(row.net), group.currency)}
              </Text>
            </View>
            <View style={[styles.track, { backgroundColor: colors.raised }]}>
              <View
                style={{
                  width: `${(Math.abs(row.net) / widest) * 100}%`,
                  backgroundColor: row.net >= 0 ? colors.add : colors.del,
                }}
              />
            </View>
          </View>
        );
      })}
      <Text style={[styles.spent, { color: colors.fgSubtle }]}>
        Total spent {formatMoney(group.spent, group.currency)}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { gap: 5 },
  line: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { flex: 1, fontFamily: fonts.body, fontSize: 15 },
  amount: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    fontVariant: ["tabular-nums"],
  },
  track: {
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
    flexDirection: "row",
  },
  spent: { fontFamily: fonts.body, fontSize: 13 },
});
