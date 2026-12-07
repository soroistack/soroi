import type { VisibleCalendar } from "~/features/api/types";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  useCalendars,
  useSetHolidays,
  useSetListed,
  useSetNotesActive,
} from "~/features/api/queries";
import {
  HOLIDAY_HUE,
  hueColors,
  hueOf,
  NOTES_HUE,
} from "~/features/calendars/colors";
import { fonts, radius, useColors, useIsDark } from "~/features/theme/theme";
import { Dot } from "~/features/ui/components/Dot";
import { ScreenState } from "~/features/ui/components/ScreenState";
import { SectionLabel } from "~/features/ui/components/SectionLabel";
import { SwitchRow } from "~/features/ui/components/SwitchRow";

const failed = (error: Error) => Alert.alert("Could not change", error.message);

/** Shows or hides calendars, Notes pages and holidays. New calendars and sharing stay on the web. */
export function CalendarsScreen() {
  const colors = useColors();
  const dark = useIsDark();
  const insets = useSafeAreaInsets();
  const calendars = useCalendars();
  const setListed = useSetListed();
  const setNotes = useSetNotesActive();
  const setHolidays = useSetHolidays();

  if (!calendars.data)
    return (
      <ScreenState
        error={calendars.error}
        onRetry={() => void calendars.refetch()}
      />
    );

  const { notesActive, holidays } = calendars.data;
  const listed = calendars.data.calendars.filter((row) => row.listed);
  const own = listed.filter((row) => row.role === "owner");
  const others = listed.filter((row) => row.role !== "owner");
  const dot = (hue: number) => <Dot color={hueColors(hue, dark).dot} />;

  const rows = (list: typeof listed) =>
    list.map((calendar) => (
      <SwitchRow
        key={calendar.id}
        label={calendar.name}
        detail={detailOf(calendar)}
        lead={dot(hueOf(calendar.color))}
        value={calendar.active}
        onChange={(active) =>
          setListed.mutate(
            { calendarId: calendar.id, listed: true, active },
            { onError: failed },
          )
        }
      />
    ));

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingBottom: insets.bottom + 24 },
      ]}
    >
      <Text style={[styles.heading, { color: colors.fg }]}>Calendars</Text>
      <SectionLabel label="My calendars" />
      <View style={[styles.block, { backgroundColor: colors.surface }]}>
        {rows(own)}
      </View>
      {others.length ? (
        <>
          <SectionLabel label="From others" />
          <View style={[styles.block, { backgroundColor: colors.surface }]}>
            {rows(others)}
          </View>
        </>
      ) : null}
      <SectionLabel label="Also show" />
      <View style={[styles.block, { backgroundColor: colors.surface }]}>
        <SwitchRow
          label="Notes pages"
          detail="Pages and tasks with a date"
          lead={dot(NOTES_HUE)}
          value={notesActive}
          onChange={(active) =>
            setNotes.mutate({ active }, { onError: failed })
          }
        />
        <SwitchRow
          label="Public holidays"
          detail={holidays.countryName ?? "Pick a country on the web first"}
          lead={dot(HOLIDAY_HUE)}
          value={holidays.active && Boolean(holidays.country)}
          disabled={!holidays.country}
          onChange={(active) =>
            setHolidays.mutate({ active }, { onError: failed })
          }
        />
      </View>
      <Text style={[styles.note, { color: colors.fgSubtle }]}>
        Make new calendars, share them and add calendars of others on
        calendar.soroi.dev.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 24 },
  heading: { fontFamily: fonts.semibold, fontSize: 20 },
  block: { borderRadius: radius.panel, paddingHorizontal: 14 },
  note: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    paddingTop: 16,
  },
});

function detailOf(calendar: VisibleCalendar) {
  if (calendar.feed) return calendar.feedError ?? "From a link";
  if (calendar.role === "owner") return undefined;
  return `${calendar.ownerName} · ${calendar.role === "edit" ? "can change" : "can see"}`;
}
