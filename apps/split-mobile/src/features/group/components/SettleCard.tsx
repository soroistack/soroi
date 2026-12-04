import type { GroupData } from "~/features/api/types";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { formatMoney } from "~/features/money/amount";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Card } from "~/features/ui/components/Card";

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
            <Text numberOfLines={1} style={[styles.text, { color: colors.fg }]}>
              {name(transfer.from)} → {name(transfer.to)}{" "}
              <Text style={styles.amount}>
                {formatMoney(transfer.amount, group.currency)}
              </Text>
            </Text>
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
                { backgroundColor: colors.raised, opacity: pressed ? 0.6 : 1 },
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
  text: { flex: 1, fontFamily: fonts.body, fontSize: 15 },
  amount: { fontFamily: fonts.semibold, fontVariant: ["tabular-nums"] },
  record: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: radius.control,
    justifyContent: "center",
  },
  recordText: { fontFamily: fonts.semibold, fontSize: 14 },
  even: { fontFamily: fonts.body, fontSize: 15 },
});
