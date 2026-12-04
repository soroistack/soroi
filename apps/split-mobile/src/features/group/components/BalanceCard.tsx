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
          row.net > 0
            ? colors.add
            : row.net < 0
              ? colors.del
              : colors.lineStrong;
        return (
          <View key={row.personId} style={styles.row}>
            <View style={styles.line}>
              <Text
                numberOfLines={1}
                style={[styles.name, { color: colors.fg }]}
              >
                {person?.isYou ? "You" : (person?.name ?? "Someone")}
              </Text>
              <Text
                style={[
                  styles.amount,
                  { color: row.net ? color : colors.fgSubtle },
                ]}
              >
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
      <View style={[styles.spent, { borderTopColor: colors.line }]}>
        <Text style={[styles.spentLabel, { color: colors.fgMuted }]}>
          Total spent
        </Text>
        <Text style={[styles.spentAmount, { color: colors.fg }]}>
          {formatMoney(group.spent, group.currency)}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { gap: 6 },
  line: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { flex: 1, fontFamily: fonts.body, fontSize: 15 },
  amount: { fontFamily: fonts.monoMedium, fontSize: 14 },
  track: {
    height: 3,
    borderRadius: 2,
    overflow: "hidden",
    flexDirection: "row",
  },
  spent: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    paddingTop: 10,
  },
  spentLabel: { fontFamily: fonts.body, fontSize: 13 },
  spentAmount: { fontFamily: fonts.mono, fontSize: 13 },
});
