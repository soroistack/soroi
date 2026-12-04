import type { GroupSummary } from "~/features/api/types";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { formatMoney } from "~/features/money/amount";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { PressScale } from "~/features/ui/components/PressScale";

export function GroupRow({ group }: { group: GroupSummary }) {
  const colors = useColors();
  const names = group.people
    .map((person) => (person.isYou ? "You" : person.name))
    .join(", ");
  const net = group.myNet;

  return (
    <PressScale
      accessibilityRole="button"
      onPress={() =>
        router.push({ pathname: "/group/[id]", params: { id: group.id } })
      }
      style={[
        styles.row,
        { backgroundColor: colors.surface, borderColor: colors.line },
      ]}
    >
      <View style={styles.main}>
        <Text numberOfLines={1} style={[styles.name, { color: colors.fg }]}>
          {group.name}
        </Text>
        <Text
          numberOfLines={1}
          style={[styles.people, { color: colors.fgSubtle }]}
        >
          {names || "No people yet"}
        </Text>
      </View>
      <View style={styles.net}>
        {net === null ? null : net === 0 ? (
          <Text style={[styles.small, { color: colors.fgSubtle }]}>even</Text>
        ) : (
          <>
            <Text
              style={[
                styles.small,
                { color: net > 0 ? colors.add : colors.del },
              ]}
            >
              {net > 0 ? "you are owed" : "you owe"}
            </Text>
            <Text
              style={[
                styles.amount,
                { color: net > 0 ? colors.add : colors.del },
              ]}
            >
              {formatMoney(Math.abs(net), group.currency)}
            </Text>
          </>
        )}
      </View>
      <Icon name="chevron" color={colors.fgSubtle} size={16} />
    </PressScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: radius.panel,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 14,
    paddingLeft: 16,
    paddingRight: 12,
  },
  main: { flex: 1, gap: 3 },
  name: { fontFamily: fonts.semibold, fontSize: 17 },
  people: { fontFamily: fonts.body, fontSize: 14 },
  net: { alignItems: "flex-end" },
  small: { fontFamily: fonts.body, fontSize: 13 },
  amount: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    fontVariant: ["tabular-nums"],
  },
});
