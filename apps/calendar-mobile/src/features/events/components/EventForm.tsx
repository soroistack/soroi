import type { ReactNode } from "react";
import type { Occurrence, VisibleCalendar } from "~/features/api/types";
import type { EventForm as Form } from "~/features/events/event-form";
import { useState } from "react";
import { selectionAsync } from "expo-haptics";
import { router, Stack } from "expo-router";
import { Alert, StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCheckNote } from "~/features/api/queries";
import { CalendarPicker } from "~/features/events/components/CalendarPicker";
import { NotesView } from "~/features/events/components/NotesView";
import { PickerField } from "~/features/events/components/PickerField";
import { PlaceLink } from "~/features/events/components/PlaceLink";
import {
  changesOfForm,
  fieldsOfForm,
  formOfEvent,
  moveStartDate,
  moveStartTime,
  newEventForm,
} from "~/features/events/event-form";
import {
  checkText,
  hasFormatting,
  setCheck,
} from "~/features/events/notes-markdown";
import {
  presetFields,
  presetOf,
  REPEAT_PRESETS,
  ruleOfForm,
} from "~/features/events/repeat-presets";
import { useConfirmDelete } from "~/features/events/use-delete-event";
import {
  defaultCalendarId,
  useSaveEvent,
} from "~/features/events/use-save-event";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Choice } from "~/features/ui/components/Choice";
import { Field } from "~/features/ui/components/Field";
import { SwitchRow } from "~/features/ui/components/SwitchRow";
import { TextHeaderButton } from "~/features/ui/components/TextHeaderButton";
import { addMonths } from "~/features/views/days";

const repeatLabels = {
  none: "Once",
  daily: "Every day",
  weekly: "Every week",
  weekdays: "Weekdays",
  monthly: "Every month",
  yearly: "Every year",
};

/** Makes or changes a timed or whole-day event. A change applies to the whole series. */
export function EventForm({
  calendars,
  occurrence,
  day,
  timeZone,
  top,
}: {
  calendars: VisibleCalendar[];
  occurrence?: Occurrence;
  day?: string;
  timeZone: string;
  top?: ReactNode;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState<Form>(() =>
    occurrence
      ? formOfEvent(occurrence, timeZone)
      : newEventForm({
          calendarId: defaultCalendarId(calendars),
          day: day ?? "",
          minutes: 9 * 60,
        }),
  );
  // Opened notes with formatting show it. Plain notes stay a text field, as on the web.
  const [formatted] = useState(occurrence ? hasFormatting(form.notes) : false);
  const [editsNotes, setEditsNotes] = useState(!formatted);
  const [savedNotes, setSavedNotes] = useState(form.notes);
  const event = useSaveEvent();
  const checkNote = useCheckNote();
  const remove = useConfirmDelete(occurrence);
  const change = (changes: Partial<Form>) =>
    setForm((current) => ({ ...current, ...changes }));

  const preset = presetOf(form, form.startDate);

  function submit() {
    if (!form.title.trim()) {
      Alert.alert("Not saved yet", "Give the event a title.");
      return;
    }
    const kind = { kind: "event" as const, birthYearKnown: false };
    if (occurrence)
      event.change(occurrence.id, {
        ...changesOfForm(form, savedNotes, timeZone),
        ...kind,
      });
    else event.add({ ...fieldsOfForm(form, timeZone), ...kind });
  }

  function tick(line: number, done: boolean) {
    setForm((current) => ({
      ...current,
      notes: setCheck(current.notes, line, done),
    }));
    setSavedNotes((current) => setCheck(current, line, done));
  }

  function check(line: number, done: boolean) {
    const text = checkText(form.notes, line);
    if (!occurrence || text === null) return;
    void selectionAsync();
    tick(line, done);
    checkNote.mutate(
      { eventId: occurrence.id, line, text, done },
      {
        onError: (error) => {
          tick(line, !done);
          Alert.alert("Could not save the tick", error.message);
        },
      },
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: occurrence ? "Event" : "New event",
          headerLeft: () => (
            <TextHeaderButton label="Cancel" onPress={() => router.back()} />
          ),
          headerRight: () => (
            <TextHeaderButton
              label="Save"
              strong
              busy={event.busy}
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
          label="Title"
          value={form.title}
          onChangeText={(title) => change({ title })}
          placeholder="Lunch with Liis"
          autoFocus={!occurrence}
          maxLength={200}
          returnKeyType="done"
        />

        {calendars.length > 0 ? (
          <View style={styles.group}>
            <Text style={[styles.label, { color: colors.fgMuted }]}>
              Calendar
            </Text>
            <CalendarPicker
              calendars={calendars}
              value={form.calendarId}
              onChange={(calendarId) => change({ calendarId })}
            />
          </View>
        ) : null}

        <View style={[styles.block, { backgroundColor: colors.surface }]}>
          <SwitchRow
            label="Any time"
            value={form.allDay}
            onChange={(allDay) => change({ allDay })}
          />
          <View style={styles.line}>
            <Text style={[styles.rowLabel, { color: colors.fgMuted }]}>
              Starts
            </Text>
            <PickerField
              mode="date"
              label="Start date"
              value={form.startDate}
              onChange={(startDate) => setForm(moveStartDate(form, startDate))}
            />
            {form.allDay ? null : (
              <PickerField
                mode="time"
                label="Start time"
                value={form.startTime}
                onChange={(startTime) =>
                  setForm(moveStartTime(form, startTime))
                }
              />
            )}
          </View>
          <View style={styles.line}>
            <Text style={[styles.rowLabel, { color: colors.fgMuted }]}>
              Ends
            </Text>
            <PickerField
              mode="date"
              label="End date"
              value={form.endDate}
              onChange={(endDate) => change({ endDate })}
            />
            {form.allDay ? null : (
              <PickerField
                mode="time"
                label="End time"
                value={form.endTime}
                onChange={(endTime) => change({ endTime })}
              />
            )}
          </View>
        </View>

        <View style={styles.group}>
          <Text style={[styles.label, { color: colors.fgMuted }]}>Repeat</Text>
          <View style={styles.choices}>
            {REPEAT_PRESETS.map((row) =>
              row === "custom" ? null : (
                <Choice
                  key={row}
                  label={repeatLabels[row]}
                  selected={preset === row}
                  onPress={() => change(presetFields(row))}
                />
              ),
            )}
            {preset === "custom" ? (
              <Choice
                label={ruleOfForm(form, form.startDate)}
                selected
                onPress={() => {}}
              />
            ) : null}
          </View>
          {form.repeat === "none" ? null : (
            <View style={styles.line}>
              <Text style={[styles.rowLabel, { color: colors.fgMuted }]}>
                Until
              </Text>
              <Choice
                label="Forever"
                selected={form.repeatEnds === "never"}
                onPress={() => change({ repeatEnds: "never" })}
              />
              {form.repeatEnds === "after" ? (
                <Choice
                  label={`${form.repeatCount} times`}
                  selected
                  onPress={() => {}}
                />
              ) : null}
              {form.repeatEnds === "on" ? (
                <PickerField
                  mode="date"
                  label="Repeat until"
                  value={form.repeatUntil}
                  onChange={(repeatUntil) => change({ repeatUntil })}
                />
              ) : (
                <Choice
                  label="Pick a day"
                  selected={false}
                  onPress={() =>
                    change({
                      repeatEnds: "on",
                      repeatUntil:
                        form.repeatUntil || addMonths(form.startDate, 3),
                    })
                  }
                />
              )}
            </View>
          )}
        </View>

        <View style={styles.place}>
          <View style={styles.grow}>
            <Field
              label="Place"
              value={form.location}
              onChangeText={(location) => change({ location })}
              placeholder="Optional"
              maxLength={200}
              returnKeyType="done"
            />
          </View>
          {form.location.trim() ? <PlaceLink place={form.location} /> : null}
        </View>

        {editsNotes ? (
          <Field
            label="Notes"
            value={form.notes}
            onChangeText={(notes) => change({ notes })}
            placeholder="Optional"
            multiline
            autoFocus={formatted}
            maxLength={5000}
            style={styles.notes}
          />
        ) : (
          <View style={styles.group}>
            <View style={styles.notesBar}>
              <Text
                style={[styles.label, styles.grow, { color: colors.fgMuted }]}
              >
                Notes
              </Text>
              <TextHeaderButton
                label="Edit notes"
                onPress={() => setEditsNotes(true)}
              />
            </View>
            <NotesView notes={form.notes} onCheck={check} />
          </View>
        )}

        {occurrence?.repeat && occurrence.repeat !== "none" ? (
          <Text style={[styles.hint, { color: colors.fgSubtle }]}>
            Changes apply to every repeat of this event.
          </Text>
        ) : null}

        {occurrence ? (
          <Button
            label="Delete event"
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
  line: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    minHeight: 48,
  },
  rowLabel: { width: 56, fontFamily: fonts.medium, fontSize: 15 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  place: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  notesBar: { flexDirection: "row", alignItems: "center" },
  grow: { flex: 1 },
  notes: { minHeight: 96, paddingTop: 12, textAlignVertical: "top" },
  hint: { fontFamily: fonts.body, fontSize: 13, textAlign: "center" },
});
