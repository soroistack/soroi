import type { ReactNode } from "react";
import type { Occurrence, VisibleCalendar } from "~/features/api/types";
import { useState } from "react";
import { router, Stack } from "expo-router";
import { Alert, StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CalendarPicker } from "~/features/events/components/CalendarPicker";
import { PickerField } from "~/features/events/components/PickerField";
import { BIRTHDAY_BASE_YEAR } from "~/features/events/kind";
import { useConfirmDelete } from "~/features/events/use-delete-event";
import {
  defaultCalendarId,
  useSaveEvent,
} from "~/features/events/use-save-event";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Field } from "~/features/ui/components/Field";
import { SwitchRow } from "~/features/ui/components/SwitchRow";
import { TextHeaderButton } from "~/features/ui/components/TextHeaderButton";
import { addDays, keyOfUtc, utcOfKey } from "~/features/views/days";

// A birthday without a known year is stored in BIRTHDAY_BASE_YEAR. The picker shows it in this year instead,
// except 29 February, which only the stored leap year has.
function pickerDay(stored: string, yearKnown: boolean) {
  if (yearKnown || stored.endsWith("-02-29")) return stored;
  return `${new Date().getFullYear()}${stored.slice(4)}`;
}

/** A name and a day that comes back every year. The birth year is optional and gives the age. */
export function BirthdayForm({
  calendars,
  occurrence,
  day,
  top,
}: {
  calendars: VisibleCalendar[];
  occurrence?: Occurrence;
  day?: string;
  top?: ReactNode;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(occurrence?.title ?? "");
  const [yearKnown, setYearKnown] = useState(
    occurrence?.birthYearKnown ?? false,
  );
  const [date, setDate] = useState(() =>
    occurrence
      ? pickerDay(keyOfUtc(occurrence.seriesStart), occurrence.birthYearKnown)
      : (day ?? ""),
  );
  const [calendarId, setCalendarId] = useState(
    occurrence?.calendarId ?? defaultCalendarId(calendars),
  );
  const { add, change, busy } = useSaveEvent();
  const remove = useConfirmDelete(occurrence);

  function submit() {
    if (!name.trim()) {
      Alert.alert("Not saved yet", "Give the person's name.");
      return;
    }
    const stored = yearKnown ? date : `${BIRTHDAY_BASE_YEAR}${date.slice(4)}`;
    const fields = {
      calendarId,
      kind: "birthday" as const,
      birthYearKnown: yearKnown,
      title: name,
      startsAt: utcOfKey(stored),
      endsAt: utcOfKey(addDays(stored, 1)),
      allDay: true,
      repeat: "yearly" as const,
      repeatUntil: null,
      repeatEvery: 1,
      repeatWeekdays: [],
      repeatCount: null,
      location: "",
      notes: "",
    };
    if (occurrence) change(occurrence.id, fields);
    else add(fields);
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: occurrence ? "Birthday" : "New birthday",
          headerLeft: () => (
            <TextHeaderButton label="Cancel" onPress={() => router.back()} />
          ),
          headerRight: () => (
            <TextHeaderButton
              label="Save"
              strong
              busy={busy}
              onPress={submit}
            />
          ),
        }}
      />
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 24 },
        ]}
      >
        {top}
        <Field
          label="Name"
          value={name}
          onChangeText={setName}
          placeholder="Jaan Tamm"
          autoFocus={!occurrence}
          maxLength={200}
          autoCapitalize="words"
        />
        {calendars.length > 1 ? (
          <View style={styles.group}>
            <Text style={[styles.label, { color: colors.fgMuted }]}>
              Calendar
            </Text>
            <CalendarPicker
              calendars={calendars}
              value={calendarId}
              onChange={setCalendarId}
            />
          </View>
        ) : null}
        <View style={[styles.block, { backgroundColor: colors.surface }]}>
          <View style={styles.line}>
            <Text style={[styles.rowLabel, { color: colors.fgMuted }]}>
              Day
            </Text>
            <PickerField
              mode="date"
              label="Birthday"
              value={date}
              onChange={setDate}
            />
          </View>
          <SwitchRow
            label="I know the year"
            detail={
              yearKnown ? "Shows the age they turn" : "Only the day counts"
            }
            value={yearKnown}
            onChange={setYearKnown}
          />
        </View>
        {occurrence ? (
          <Button
            label="Delete birthday"
            kind="danger"
            busy={remove.busy}
            onPress={remove.confirm}
          />
        ) : null}
      </KeyboardAwareScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  group: { gap: 8 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  block: {
    borderRadius: radius.panel,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  line: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48 },
  rowLabel: { width: 56, fontFamily: fonts.medium, fontSize: 15 },
});
