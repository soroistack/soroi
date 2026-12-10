import type { Alarm, Weekday } from "~/features/alarms/alarm";
import { useEffect, useState } from "react";
import { uuid } from "expo";
import { selectionAsync } from "expo-haptics";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  newAlarm,
  nextRing,
  SNOOZE_OPTIONS,
  untilLabel,
  WEEK,
} from "~/features/alarms/alarm";
import { TimePicker } from "~/features/alarms/components/TimePicker";
import { previewSound, stopPreview } from "~/features/alarms/native";
import { askAlarmPermissions } from "~/features/alarms/permissions";
import { SOUNDS } from "~/features/alarms/sounds";
import { deleteAlarm, getAlarm, saveAlarm } from "~/features/alarms/store";
import { useNow } from "~/features/alarms/use-now";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Field } from "~/features/ui/components/Field";
import { Icon } from "~/features/ui/components/Icon";
import { SectionLabel } from "~/features/ui/components/SectionLabel";
import { Segmented } from "~/features/ui/components/Segmented";
import { TextHeaderButton } from "~/features/ui/components/TextHeaderButton";

type Snooze = `${(typeof SNOOZE_OPTIONS)[number]}`;

const SNOOZE_LABELS = SNOOZE_OPTIONS.map(
  (minutes) =>
    [`${minutes}` as Snooze, minutes === 0 ? "Off" : `${minutes} min`] as const,
);

/** Makes a new alarm, or changes the one in `id`. */
export function AlarmScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const now = useNow();
  const existing = id ? getAlarm(id) : undefined;
  const [draft, setDraft] = useState<Omit<Alarm, "enabled">>(
    () => existing ?? newAlarm(uuid.v4(), new Date()),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => stopPreview, []);

  const change = (part: Partial<Alarm>) =>
    setDraft((current) => ({ ...current, ...part }));

  const toggleDay = (day: Weekday) => {
    void selectionAsync();
    change({
      days: draft.days.includes(day)
        ? draft.days.filter((d) => d !== day)
        : [...draft.days, day].sort(),
    });
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (!existing) await askAlarmPermissions();
      await saveAlarm({ ...draft, label: draft.label.trim(), enabled: true });
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The alarm was not set.");
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing) return;
    await deleteAlarm(existing.id);
    router.back();
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: existing ? "Alarm" : "New alarm",
          headerLeft: () => (
            <TextHeaderButton label="Cancel" onPress={() => router.back()} />
          ),
          headerRight: () => (
            <TextHeaderButton
              label="Save"
              strong
              busy={busy}
              onPress={() => void save()}
            />
          ),
        }}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 32 },
        ]}
      >
        <TimePicker
          hour={draft.hour}
          minute={draft.minute}
          onChange={(hour, minute) => change({ hour, minute })}
        />
        <Text style={[styles.until, { color: colors.fgMuted }]}>
          Rings {untilLabel(nextRing(draft, now), now)}
        </Text>
        {error ? (
          <Text style={[styles.error, { color: colors.del }]}>{error}</Text>
        ) : null}

        <SectionLabel label="Repeat" />
        <View style={styles.days}>
          {WEEK.map(([day, short, long]) => {
            const on = draft.days.includes(day);
            return (
              <Pressable
                key={day}
                accessibilityRole="checkbox"
                accessibilityLabel={long}
                accessibilityState={{ checked: on }}
                onPress={() => toggleDay(day)}
                style={[
                  styles.day,
                  {
                    backgroundColor: on ? colors.accentSoft : colors.surface,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.dayLabel,
                    { color: on ? colors.accent : colors.fgMuted },
                  ]}
                >
                  {short}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <SectionLabel label="Label" />
        <Field
          value={draft.label}
          onChangeText={(label) => change({ label })}
          placeholder="Alarm"
          returnKeyType="done"
          maxLength={60}
        />

        <SectionLabel label="Sound" />
        <View style={[styles.list, { backgroundColor: colors.surface }]}>
          {SOUNDS.map(([key, name]) => {
            const on = draft.sound === key;
            return (
              <Pressable
                key={key}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  void selectionAsync();
                  change({ sound: key });
                  previewSound(key);
                }}
                style={({ pressed }) => [
                  styles.option,
                  (on || pressed) && { backgroundColor: colors.selected },
                ]}
              >
                <Text style={[styles.optionLabel, { color: colors.fg }]}>
                  {name}
                </Text>
                {on ? (
                  <Icon name="check" color={colors.accent} size={18} />
                ) : null}
              </Pressable>
            );
          })}
        </View>

        <SectionLabel label="Snooze" />
        <Segmented
          options={SNOOZE_LABELS}
          value={`${draft.snoozeMinutes}` as Snooze}
          onChange={(value) => change({ snoozeMinutes: Number(value) })}
        />

        {existing ? (
          <View style={styles.delete}>
            <Button
              label="Delete alarm"
              kind="danger"
              onPress={() => void remove()}
            />
          </View>
        ) : null}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 8 },
  until: {
    fontFamily: fonts.body,
    fontSize: 14,
    textAlign: "center",
    paddingTop: 4,
  },
  error: {
    fontFamily: fonts.body,
    fontSize: 14,
    textAlign: "center",
    paddingTop: 8,
  },
  days: { flexDirection: "row", gap: 6 },
  day: {
    flex: 1,
    height: 40,
    borderRadius: radius.chip,
    alignItems: "center",
    justifyContent: "center",
  },
  dayLabel: { fontFamily: fonts.medium, fontSize: 14 },
  list: { borderRadius: radius.panel, padding: 4 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radius.control,
  },
  optionLabel: { fontFamily: fonts.body, fontSize: 15 },
  delete: { paddingTop: 32 },
});
