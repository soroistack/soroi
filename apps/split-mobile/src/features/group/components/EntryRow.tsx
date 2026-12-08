import type { EntryData, GroupData } from "~/features/api/types";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { shortDay } from "~/features/entries/days";
import { formatMoney } from "~/features/money/amount";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Dot } from "~/features/ui/components/Dot";

// The same lines as the web EntryRow: who paid, and what the entry means for you.
// The dot shows your side of it: owed to you, owed by you, or nothing.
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
  const dot = !mine || lent === 0 ? colors.lineStrong : tone;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.pressed },
      ]}
    >
      <Dot color={dot} />
      <View style={styles.main}>
        <Text numberOfLines={1} style={[styles.title, { color: colors.fg }]}>
          {payment ? who : entry.title}
        </Text>
        <Text numberOfLines={1} style={[styles.sub, { color: colors.fgMuted }]}>
          {shortDay(entry.day)} ·{" "}
          {payment
            ? `${money(entry.amount)}${entry.confirmedAt ? " · confirmed" : ""}`
            : who}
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
    minHeight: 52,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginHorizontal: -10,
    borderRadius: radius.control,
  },
  main: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.medium, fontSize: 15 },
  sub: { fontFamily: fonts.body, fontSize: 12 },
  side: { alignItems: "flex-end", gap: 2 },
  amount: { fontFamily: fonts.monoMedium, fontSize: 14 },
});
