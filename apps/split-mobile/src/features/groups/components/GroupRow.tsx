import type { GroupSummary } from "~/features/api/types";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { formatMoney } from "~/features/money/amount";
import { fonts, radius, useColors } from "~/features/theme/theme";

export function GroupRow({ group }: { group: GroupSummary }) {
  const colors = useColors();
  const names = group.people
    .map((person) => (person.isYou ? "You" : person.name))
    .join(", ");
  const net = group.myNet;
  const tone = net && net > 0 ? colors.add : colors.del;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() =>
        router.push({ pathname: "/group/[id]", params: { id: group.id } })
      }
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.pressed },
      ]}
    >
      <View style={styles.main}>
        <Text numberOfLines={1} style={[styles.name, { color: colors.fg }]}>
          {group.name}
        </Text>
        <Text
          numberOfLines={1}
          style={[styles.people, { color: colors.fgMuted }]}
        >
          {names || "No people yet"}
        </Text>
      </View>
      <View style={styles.net}>
        {net === null ? null : net === 0 ? (
          <Text style={[styles.small, { color: colors.fgSubtle }]}>even</Text>
        ) : (
          <>
            <Text style={[styles.small, { color: tone }]}>
              {net > 0 ? "you are owed" : "you owe"}
            </Text>
            <Text style={[styles.amount, { color: tone }]}>
              {formatMoney(Math.abs(net), group.currency)}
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
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginHorizontal: -10,
    borderRadius: radius.control,
  },
  main: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.medium, fontSize: 16 },
  people: { fontFamily: fonts.body, fontSize: 13 },
  net: { alignItems: "flex-end", gap: 2 },
  small: { fontFamily: fonts.body, fontSize: 12 },
  amount: { fontFamily: fonts.monoMedium, fontSize: 15 },
});
