import type { GroupData } from "~/features/api/types";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { formatMoney } from "~/features/money/amount";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Card } from "~/features/ui/components/Card";

function payLine(from: string, to: string) {
  const verb = from === "You" ? "pay" : "pays";
  return `${from} ${verb} ${to === "You" ? "you" : to}`;
}

// The fewest payments that make everyone even. "Record" opens a payment with the values in.
export function SettleCard({ group }: { group: GroupData }) {
  const colors = useColors();
  const people = new Map(group.people.map((person) => [person.id, person]));
  const name = (id: string) => {
    const person = people.get(id);
    return person?.isYou ? "You" : (person?.name ?? "Someone");
  };

  return (
    <Card title="Settle up">
      {group.plan.length ? (
        group.plan.map((transfer) => (
          <View key={`${transfer.from}-${transfer.to}`} style={styles.row}>
            <View style={styles.main}>
              <Text
                numberOfLines={1}
                style={[styles.text, { color: colors.fg }]}
              >
                {payLine(name(transfer.from), name(transfer.to))}
              </Text>
              <Text style={[styles.amount, { color: colors.fg }]}>
                {formatMoney(transfer.amount, group.currency)}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Record that ${name(transfer.from)} paid ${name(transfer.to)}`}
              onPress={() =>
                router.push({
                  pathname: "/payment",
                  params: {
                    groupId: group.id,
                    from: transfer.from,
                    to: transfer.to,
                    amount: String(transfer.amount),
                  },
                })
              }
              style={({ pressed }) => [
                styles.record,
                {
                  backgroundColor: pressed ? colors.pressed : colors.raised,
                  borderColor: colors.line,
                },
              ]}
            >
              <Text style={[styles.recordText, { color: colors.fg }]}>
                Record
              </Text>
            </Pressable>
          </View>
        ))
      ) : (
        <Text style={[styles.even, { color: colors.fgSubtle }]}>
          Everyone is even.
        </Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  main: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  text: { flex: 1, fontFamily: fonts.body, fontSize: 15 },
  amount: { fontFamily: fonts.monoMedium, fontSize: 14 },
  record: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: radius.chip,
    borderWidth: 1,
    justifyContent: "center",
  },
  recordText: { fontFamily: fonts.medium, fontSize: 13 },
  even: { fontFamily: fonts.body, fontSize: 15 },
});
