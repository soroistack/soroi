import type { EntryData, GroupData } from "~/features/api/types";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { shortDay } from "~/features/entries/days";
import { formatMoney } from "~/features/money/amount";
import { fonts, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

// The same lines as the web EntryRow: who paid, and what the entry means for you.
export function EntryRow({
  entry,
  group,
  onPress,
}: {
  entry: EntryData;
  group: GroupData;
  onPress: () => void;
}) {
  const colors = useColors();
  const money = (minor: number) => formatMoney(minor, group.currency);
  const youId = group.people.find((person) => person.isYou)?.id ?? null;
  const label = (id: string) =>
    id === youId
      ? "You"
      : (group.people.find((person) => person.id === id)?.name ?? "Someone");
  const payers = entry.shares.filter((row) => row.paid > 0);
  const mine = entry.shares.find((row) => row.personId === youId);
  const lent = mine ? mine.paid - mine.owed : 0;
  const payment = entry.kind === "payment";
  const receiver = entry.shares.find((row) => row.owed > 0);
  const who = payment
    ? `${label(payers[0]?.personId ?? "")} paid ${receiver ? label(receiver.personId).replace(/^You$/, "you") : "someone"}`
    : payers.length === 1
      ? `${label(payers[0]!.personId)} paid ${money(entry.amount)}`
      : `${payers.length} people paid ${money(entry.amount)}`;
  const tone = lent > 0 ? colors.add : colors.del;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <View
        style={[
          styles.badge,
          { backgroundColor: payment ? colors.raised : colors.accentSoft },
        ]}
      >
        <Icon
          name={payment ? "payment" : "receipt"}
          color={payment ? colors.fgMuted : colors.accent}
          size={18}
        />
      </View>
      <View style={styles.main}>
        <Text numberOfLines={1} style={[styles.title, { color: colors.fg }]}>
          {payment ? who : entry.title}
        </Text>
        <Text
          numberOfLines={1}
          style={[styles.sub, { color: colors.fgSubtle }]}
        >
          {shortDay(entry.day)} · {payment ? money(entry.amount) : who}
        </Text>
      </View>
      <View style={styles.side}>
        {!mine || lent === 0 ? (
          <Text style={[styles.sub, { color: colors.fgSubtle }]}>
            {mine ? "even" : "not involved"}
          </Text>
        ) : payment ? (
          <Text style={[styles.sub, { color: tone }]}>
            {lent > 0 ? "you paid" : "you got"}
          </Text>
        ) : (
          <>
            <Text style={[styles.sub, { color: tone }]}>
              {lent > 0 ? "you lent" : "you borrowed"}
            </Text>
            <Text style={[styles.amount, { color: tone }]}>
              {money(Math.abs(lent))}
            </Text>
          </>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  badge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  main: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.medium, fontSize: 16 },
  sub: { fontFamily: fonts.body, fontSize: 13 },
  side: { alignItems: "flex-end" },
  amount: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    fontVariant: ["tabular-nums"],
  },
});
