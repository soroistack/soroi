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

// The fewest payments that make everyone even. "Pay" opens the receiver's details for a debt of yours;
// "Record" opens a payment with the values in.
export function SettleCard({ group }: { group: GroupData }) {
  const colors = useColors();
  const people = new Map(group.people.map((person) => [person.id, person]));
  const name = (id: string) => {
    const person = people.get(id);
    return person?.isYou ? "You" : (person?.name ?? "Someone");
  };
  const youId = group.people.find((person) => person.isYou)?.id;

  return (
    <Card title="Settle up">
      {group.plan.length ? (
        group.plan.map((transfer) => {
          const yours = transfer.from === youId;
          const payTo = people.get(transfer.to)?.payTo ?? [];
          return (
            <View key={`${transfer.from}-${transfer.to}`} style={styles.row}>
              <View style={styles.side}>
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
                {yours ? (
                  <Text
                    numberOfLines={1}
                    style={[styles.details, { color: colors.fgSubtle }]}
                  >
                    {payTo.length
                      ? payTo.join(" · ")
                      : "No payment details yet"}
                  </Text>
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  yours
                    ? `Pay ${name(transfer.to)}`
                    : `Record that ${name(transfer.from)} paid ${name(transfer.to)}`
                }
                onPress={() =>
                  router.push({
                    pathname: yours ? "/pay" : "/payment",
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
                    backgroundColor: yours
                      ? colors.accent
                      : pressed
                        ? colors.selected
                        : colors.raised,
                    opacity: yours && pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.recordText,
                    { color: yours ? colors.accentInk : colors.fg },
                  ]}
                >
                  {yours ? "Pay" : "Record"}
                </Text>
              </Pressable>
            </View>
          );
        })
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
  side: { flex: 1, gap: 2 },
  main: { flexDirection: "row", alignItems: "center", gap: 8 },
  details: { fontFamily: fonts.body, fontSize: 12 },
  text: { flex: 1, fontFamily: fonts.body, fontSize: 15 },
  amount: { fontFamily: fonts.monoMedium, fontSize: 14 },
  record: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: radius.chip,
    justifyContent: "center",
  },
  recordText: { fontFamily: fonts.medium, fontSize: 13 },
  even: { fontFamily: fonts.body, fontSize: 15 },
});
