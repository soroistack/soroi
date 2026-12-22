import type { Project } from "~/features/sync/types";
import { StyleSheet, Text, View } from "react-native";
import { projectColor } from "~/features/projects/project-colors";
import { fonts, useColors } from "~/features/theme/theme";
import { Dot } from "~/features/ui/components/Dot";

/** A project's colour, name and client, or "No project". */
export function ProjectLabel({
  project,
  size = 13,
}: {
  project: Project | null | undefined;
  size?: number;
}) {
  const colors = useColors();
  return (
    <View style={styles.row}>
      <Dot
        color={
          project
            ? projectColor(project.color, colors.fgSubtle)
            : colors.lineStrong
        }
      />
      <Text
        numberOfLines={1}
        style={[
          styles.text,
          { fontSize: size, color: project ? colors.fgMuted : colors.fgSubtle },
        ]}
      >
        {project
          ? [project.name, project.client].filter(Boolean).join(" · ")
          : "No project"}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  text: { fontFamily: fonts.body, flexShrink: 1 },
});
