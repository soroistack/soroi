import type { Form, Opened } from "~/features/entry/draft";
import { useRef, useState } from "react";
import {
  notificationAsync,
  NotificationFeedbackType,
  selectionAsync,
} from "expo-haptics";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { addDays, clockOf, dayLabel, dayOf } from "~/features/clock/clock";
import { changesOf, draftOf, formOf } from "~/features/entry/draft";
import { ProjectLabel } from "~/features/projects/components/ProjectLabel";
import { pickProject } from "~/features/projects/pick";
import { useData } from "~/features/sync/data";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { addEntry, changeEntry, deleteEntry } from "~/features/timer/actions";
import { Button } from "~/features/ui/components/Button";
import { Field } from "~/features/ui/components/Field";
import { Icon } from "~/features/ui/components/Icon";

/** Adds an entry by hand (`?day=`), or changes one (`?id=`). */
export function EntryScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string; day?: string }>();
  const data = useData();
  const entry = params.id
    ? (data.entries.find((item) => item.id === params.id) ?? null)
    : null;
  const today = dayOf(new Date());
  const [opened] = useState<Opened | null>(
    () => entry && { entry, form: formOf(entry) },
  );
  const [form, setForm] = useState<Form>(() => {
    if (opened) return opened.form;
    const past = params.day !== undefined && params.day < today;
    const end = past ? "10:00" : clockOf(new Date());
    return {
      description: "",
      projectId: null,
      day: past ? params.day! : today,
      start: end < "09:00" ? end : "09:00",
      end,
    };
  });
  const saved = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const running = Boolean(entry && !entry.endedAt);
  const locked = entry?.locked ?? false;
  const set = (next: Partial<Form>) => {
    setError(null);
    setForm((current) => ({ ...current, ...next }));
  };

  if (params.id && !entry) {
    return (
      <View style={styles.gone}>
        <Stack.Screen options={{ title: "Entry" }} />
        <Text style={[styles.note, { color: colors.fgMuted }]}>
          This entry is gone. It was deleted, maybe on another device.
        </Text>
        <Button label="Close" onPress={() => router.back()} />
      </View>
    );
  }

  function save() {
    // A second tap while the screen closes would add the entry twice.
    if (saved.current) return;
    const result = draftOf(form, opened);
    if ("error" in result) {
      setError(result.error);
      void notificationAsync(NotificationFeedbackType.Error);
      return;
    }
    saved.current = true;
    if (entry && opened) {
      changeEntry(entry, changesOf(opened.entry, result.draft));
    } else {
      addEntry(result.draft);
    }
    void notificationAsync(NotificationFeedbackType.Success);
    router.back();
  }

  function remove() {
    if (!entry) return;
    Alert.alert("Delete this entry?", undefined, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          deleteEntry(entry);
          router.back();
        },
      },
    ]);
  }

  return (
    <KeyboardAwareScrollView
      bottomOffset={24}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        styles.content,
        { paddingBottom: insets.bottom + 24 },
      ]}
    >
      <Stack.Screen
        options={{
          title: entry ? (running ? "Running timer" : "Entry") : "New entry",
        }}
      />
      {locked ? (
        <View style={[styles.locked, { backgroundColor: colors.surface }]}>
          <Icon name="lock" color={colors.fgMuted} size={14} />
          <Text style={[styles.note, { color: colors.fgMuted, flex: 1 }]}>
            This period is locked. Ask an admin to unlock it before you change
            the entry.
          </Text>
        </View>
      ) : null}
      <Field
        label="Description"
        value={form.description}
        onChangeText={(description) => set({ description })}
        placeholder="What did you work on?"
        maxLength={500}
        editable={!locked}
        autoFocus={!entry}
      />
      <View style={styles.group}>
        <Text style={[styles.label, { color: colors.fgMuted }]}>Project</Text>
        <Pressable
          accessibilityRole="button"
          disabled={locked}
          onPress={() =>
            pickProject(form.projectId, (projectId) => set({ projectId }))
          }
          style={({ pressed }) => [
            styles.select,
            { backgroundColor: pressed ? colors.selected : colors.surface },
          ]}
        >
          <ProjectLabel
            project={data.projects.find((item) => item.id === form.projectId)}
            size={16}
          />
        </Pressable>
      </View>
      <View style={styles.group}>
        <Text style={[styles.label, { color: colors.fgMuted }]}>Day</Text>
        <View style={[styles.select, { backgroundColor: colors.surface }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Day before"
            disabled={locked}
            hitSlop={8}
            onPress={() => {
              void selectionAsync();
              set({ day: addDays(form.day, -1) });
            }}
          >
            <Icon name="back" color={colors.fgMuted} size={16} />
          </Pressable>
          <Text style={[styles.day, { color: colors.fg }]}>
            {dayLabel(form.day, today)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Day after"
            disabled={locked || form.day >= today}
            hitSlop={8}
            onPress={() => {
              void selectionAsync();
              set({ day: addDays(form.day, 1) });
            }}
            style={form.day >= today && { opacity: 0.3 }}
          >
            <Icon name="forward" color={colors.fgMuted} size={16} />
          </Pressable>
        </View>
      </View>
      <View style={styles.times}>
        <View style={styles.time}>
          <Field
            label="Start"
            value={form.start}
            onChangeText={(start) => set({ start })}
            placeholder="09:00"
            keyboardType="numbers-and-punctuation"
            editable={!locked}
            style={styles.clock}
          />
        </View>
        <View style={styles.time}>
          <Field
            label="End"
            value={form.end}
            onChangeText={(end) => set({ end })}
            placeholder={running ? "running" : "17:00"}
            keyboardType="numbers-and-punctuation"
            editable={!locked}
            style={styles.clock}
          />
        </View>
      </View>
      {running ? (
        <Text style={[styles.note, { color: colors.fgSubtle }]}>
          Leave the end empty to keep the timer running.
        </Text>
      ) : null}
      {error ? (
        <Text style={[styles.note, { color: colors.del }]}>{error}</Text>
      ) : null}
      {!locked ? (
        <View style={styles.actions}>
          <Button label="Save" kind="primary" onPress={save} />
          {entry ? (
            <Button label="Delete" kind="danger" onPress={remove} />
          ) : null}
        </View>
      ) : null}
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  gone: { flex: 1, padding: 24, gap: 16, justifyContent: "center" },
  group: { gap: 6 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  select: {
    minHeight: 44,
    borderRadius: radius.control,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  day: { flex: 1, textAlign: "center", fontFamily: fonts.medium, fontSize: 16 },
  times: { flexDirection: "row", gap: 12 },
  time: { flex: 1 },
  clock: { fontFamily: fonts.mono },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
  locked: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    padding: 12,
    borderRadius: radius.control,
  },
  actions: { gap: 10, marginTop: 8 },
});
