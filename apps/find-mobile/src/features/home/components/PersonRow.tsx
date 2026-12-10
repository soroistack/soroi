import type { Person } from "~/features/api/types";
import { StyleSheet, Text, View } from "react-native";
import {
  ago,
  initials,
  personColor,
  radius as accuracyText,
  stayed,
} from "~/features/people/format";
import { fonts, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

function detail(person: Person) {
  if (person.paused) return "Sharing paused";
  if (person.fixedAt === null) return "No location yet";
  return [stayed(person.since), accuracyText(person.accuracy)]
    .filter(Boolean)
    .join(" · ");
}

export function PersonRow({
  person,
  selected,
  onPress,
}: {
  person: Person;
  selected: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  const when = person.asking
    ? "Updating…"
    : person.checkedAt !== null
      ? ago(person.checkedAt)
      : null;
  return (
    <PressScale
      onPress={onPress}
      disabled={!person.position}
      accessibilityRole="button"
      style={[
        styles.row,
        { backgroundColor: selected ? colors.selected : "transparent" },
      ]}
    >
      <View
        style={[
          styles.avatar,
          {
            backgroundColor: personColor(person.id),
            opacity: person.position ? 1 : 0.4,
          },
        ]}
      >
        <Text style={styles.initials}>{initials(person.name)}</Text>
      </View>
      <View style={styles.text}>
        <Text style={[styles.name, { color: colors.fg }]} numberOfLines={1}>
          {person.name}
        </Text>
        <Text
          style={[styles.detail, { color: colors.fgMuted }]}
          numberOfLines={1}
        >
          {detail(person)}
        </Text>
      </View>
      <View style={styles.side}>
        {when ? (
          <Text style={[styles.when, { color: colors.fgSubtle }]}>{when}</Text>
        ) : null}
        {person.battery !== null ? (
          <Text
            style={[
              styles.when,
              { color: person.battery <= 15 ? colors.del : colors.fgSubtle },
            ]}
          >
            {person.battery}%
          </Text>
        ) : null}
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  initials: { fontFamily: fonts.semibold, fontSize: 13, color: "#ffffff" },
  text: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.medium, fontSize: 15 },
  detail: { fontFamily: fonts.body, fontSize: 13 },
  side: { alignItems: "flex-end", gap: 2 },
  when: { fontFamily: fonts.mono, fontSize: 12 },
});
