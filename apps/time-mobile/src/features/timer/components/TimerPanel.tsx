import type { Project } from "~/features/sync/types";
import { useState } from "react";
import { impactAsync, ImpactFeedbackStyle } from "expo-haptics";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { clockOf, formatTimer } from "~/features/clock/clock";
import { useNow } from "~/features/clock/use-now";
import { ProjectLabel } from "~/features/projects/components/ProjectLabel";
import { pickProject } from "~/features/projects/pick";
import { useData } from "~/features/sync/data";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { startTimer, stopTimer } from "~/features/timer/actions";
import { Icon } from "~/features/ui/components/Icon";
import { PressScale } from "~/features/ui/components/PressScale";

/** The running timer with Stop, or a description, a project and Start. */
export function TimerPanel() {
  const colors = useColors();
  const { running, projects } = useData();
  const now = useNow(Boolean(running));
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState<string | null>(null);
  const byId = (id: string | null) =>
    id ? projects.find((item) => item.id === id) : undefined;
  const project: Project | undefined = byId(
    running ? running.projectId : projectId,
  );

  function toggle() {
    void impactAsync(ImpactFeedbackStyle.Medium);
    if (running) {
      stopTimer();
      return;
    }
    startTimer({ description, projectId });
    setDescription("");
    setProjectId(null);
  }

  return (
    <View style={[styles.panel, { backgroundColor: colors.surface }]}>
      {running ? (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Change the running timer"
          onPress={() =>
            router.push({ pathname: "/entry", params: { id: running.id } })
          }
          style={styles.info}
        >
          <Text
            style={[styles.timer, { color: colors.accent }]}
            accessibilityRole="timer"
          >
            {formatTimer(now - Date.parse(running.startedAt))}
          </Text>
          <Text
            numberOfLines={2}
            style={[
              styles.description,
              { color: running.description ? colors.fg : colors.fgSubtle },
            ]}
          >
            {running.description || "No description"}
          </Text>
          <View style={styles.meta}>
            <ProjectLabel project={project} />
            <Text style={[styles.since, { color: colors.fgSubtle }]}>
              since {clockOf(running.startedAt)}
            </Text>
          </View>
        </Pressable>
      ) : (
        <View style={styles.info}>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="What are you working on?"
            maxLength={500}
            placeholderTextColor={colors.fgSubtle}
            selectionColor={colors.accent}
            returnKeyType="go"
            onSubmitEditing={toggle}
            style={[styles.input, { color: colors.fg }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Pick a project"
            hitSlop={6}
            onPress={() => pickProject(projectId, setProjectId)}
            style={({ pressed }) => [
              styles.project,
              { backgroundColor: pressed ? colors.selected : colors.raised },
            ]}
          >
            <ProjectLabel project={project} size={14} />
          </Pressable>
        </View>
      )}
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={running ? "Stop the timer" : "Start the timer"}
        onPress={toggle}
        style={[
          styles.button,
          { backgroundColor: running ? colors.delSoft : colors.accent },
        ]}
      >
        <Icon
          name={running ? "stop" : "play"}
          color={running ? colors.del : colors.accentInk}
          size={18}
        />
        <Text
          style={[
            styles.buttonLabel,
            { color: running ? colors.del : colors.accentInk },
          ]}
        >
          {running ? "Stop" : "Start"}
        </Text>
      </PressScale>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.panel, padding: 16, gap: 16 },
  info: { gap: 8 },
  timer: { fontFamily: fonts.monoMedium, fontSize: 40, letterSpacing: -1 },
  description: { fontFamily: fonts.medium, fontSize: 18 },
  meta: { flexDirection: "row", alignItems: "center", gap: 8 },
  since: { fontFamily: fonts.mono, fontSize: 12, marginLeft: "auto" },
  input: { fontFamily: fonts.medium, fontSize: 18, minHeight: 44 },
  project: {
    alignSelf: "flex-start",
    flexDirection: "row",
    minHeight: 36,
    paddingHorizontal: 12,
    alignItems: "center",
    borderRadius: radius.control,
    maxWidth: "100%",
  },
  button: {
    height: 52,
    borderRadius: radius.control,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  buttonLabel: { fontFamily: fonts.semibold, fontSize: 17 },
});
