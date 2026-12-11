import type { EventKind } from "~/features/events/kind";
import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import {
  cachedOccurrence,
  phoneTimeZone,
  useCalendars,
} from "~/features/api/queries";
import { BirthdayForm } from "~/features/events/components/BirthdayForm";
import { EventForm } from "~/features/events/components/EventForm";
import { ReadOnlyEvent } from "~/features/events/components/ReadOnlyEvent";
import { ScreenState } from "~/features/ui/components/ScreenState";
import { Segmented } from "~/features/ui/components/Segmented";
import { todayIn } from "~/features/views/days";

const KINDS = [
  ["event", "Event"],
  ["birthday", "Birthday"],
] as const;

/** Opens an event (`id`) to change it, or makes a new one on `day`. */
export function EventScreen() {
  const { id, day } = useLocalSearchParams<{ id?: string; day?: string }>();
  const calendars = useCalendars();
  const [kind, setKind] = useState<EventKind>("event");
  const timeZone = phoneTimeZone();

  if (!calendars.data)
    return (
      <ScreenState
        error={calendars.error}
        onRetry={() => void calendars.refetch()}
      />
    );

  const occurrence = id ? cachedOccurrence(id) : null;
  if (id && !occurrence)
    return (
      <ScreenState
        error={new Error("This event is not here any more.")}
        onRetry={() => void calendars.refetch()}
      />
    );

  const all = calendars.data.calendars;
  const writable = all.filter(
    (calendar) => calendar.role !== "view" && !calendar.feed,
  );
  const calendar = occurrence
    ? all.find((row) => row.id === occurrence.calendarId)
    : undefined;

  if (occurrence && (!calendar || calendar.role === "view" || calendar.feed))
    return (
      <ReadOnlyEvent
        occurrence={occurrence}
        calendar={calendar}
        timeZone={timeZone}
      />
    );

  if (occurrence)
    return occurrence.kind === "birthday" ? (
      <BirthdayForm calendars={writable} occurrence={occurrence} />
    ) : (
      <EventForm
        calendars={writable}
        occurrence={occurrence}
        timeZone={timeZone}
      />
    );

  const kindSwitch = (
    <View style={styles.kind}>
      <Segmented options={KINDS} value={kind} onChange={setKind} />
    </View>
  );
  const startDay = day ?? todayIn(timeZone);
  return kind === "birthday" ? (
    <BirthdayForm calendars={writable} day={startDay} top={kindSwitch} />
  ) : (
    <EventForm
      calendars={writable}
      day={startDay}
      timeZone={timeZone}
      top={kindSwitch}
    />
  );
}

const styles = StyleSheet.create({
  kind: { paddingBottom: 4 },
});
