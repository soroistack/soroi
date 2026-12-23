import type { Project, Recent } from "~/features/sync/types";
import { impactAsync, ImpactFeedbackStyle } from "expo-haptics";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ProjectLabel } from "~/features/projects/components/ProjectLabel";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { startTimer } from "~/features/timer/actions";
import { Icon } from "~/features/ui/components/Icon";

/** One tap starts the same work again. */
export function RecentRow({
  item,
  project,
}: {
  item: Recent;
  project: Project | undefined;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Start ${item.description || project?.name || "timer"}`}
      onPress={() => {
        void impactAsync(ImpactFeedbackStyle.Medium);
        startTimer(item);
      }}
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
            { color: item.description ? colors.fg : colors.fgSubtle },
          ]}
        >
          {item.description || "No description"}
        </Text>
        <ProjectLabel project={project} />
      </View>
      <View style={[styles.play, { backgroundColor: colors.raised }]}>
        <Icon name="play" color={colors.accent} size={14} />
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
  play: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
});
