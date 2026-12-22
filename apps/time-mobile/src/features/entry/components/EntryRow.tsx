import type { Entry, Project } from "~/features/sync/types";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { clockOf, entryMs, formatHours } from "~/features/clock/clock";
import { ProjectLabel } from "~/features/projects/components/ProjectLabel";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

export function EntryRow({
  entry,
  project,
  now,
}: {
  entry: Entry;
  project: Project | undefined;
  now: number;
}) {
  const colors = useColors();
  const running = !entry.endedAt;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() =>
        router.push({ pathname: "/entry", params: { id: entry.id } })
      }
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.pressed },
      ]}
    >
      <View style={styles.main}>
        <Text
          numberOfLines={1}
          style={[
            styles.description,
            { color: entry.description ? colors.fg : colors.fgSubtle },
          ]}
        >
          {entry.description || "No description"}
        </Text>
        <ProjectLabel project={project} />
      </View>
      <View style={styles.side}>
        <Text
          style={[
            styles.length,
            { color: running ? colors.accent : colors.fg },
          ]}
        >
          {formatHours(entryMs(entry, now))}
        </Text>
        <View style={styles.times}>
          {entry.locked ? (
            <Icon name="lock" color={colors.fgSubtle} size={11} />
          ) : null}
          <Text style={[styles.clock, { color: colors.fgSubtle }]}>
            {clockOf(entry.startedAt)} to{" "}
            {entry.endedAt ? clockOf(entry.endedAt) : "now"}
            {entry.pending ? " ·" : ""}
          </Text>
        </View>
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
  main: { flex: 1, gap: 3 },
  description: { fontFamily: fonts.medium, fontSize: 16 },
  side: { alignItems: "flex-end", gap: 3 },
  length: { fontFamily: fonts.monoMedium, fontSize: 15 },
  times: { flexDirection: "row", alignItems: "center", gap: 4 },
  clock: { fontFamily: fonts.mono, fontSize: 12 },
});
