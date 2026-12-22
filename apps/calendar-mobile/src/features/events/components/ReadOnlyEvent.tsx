import type { Occurrence, VisibleCalendar } from "~/features/api/types";
import { Stack } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { hueColors, hueOf } from "~/features/calendars/colors";
import { NotesView } from "~/features/events/components/NotesView";
import { PlaceLink } from "~/features/events/components/PlaceLink";
import { ageOn } from "~/features/events/kind";
import { birthdayLabel, ruleLabel } from "~/features/events/series-label";
import { fonts, useColors, useIsDark } from "~/features/theme/theme";
import { Dot } from "~/features/ui/components/Dot";
import { Icon } from "~/features/ui/components/Icon";
import { addDays, keyIn, keyOfUtc } from "~/features/views/days";
import { clock, dayLabel } from "~/features/views/format";

function whenLabel(occurrence: Occurrence, timeZone: string) {
  if (occurrence.kind === "birthday") {
    return birthdayLabel(
      occurrence.seriesStart,
      ageOn(
        occurrence.seriesStart,
        occurrence.start,
        occurrence.birthYearKnown,
      ),
    );
  }
  if (occurrence.repeat !== "none")
    return ruleLabel(occurrence, timeZone, false);
  if (occurrence.allDay) {
    const first = keyOfUtc(occurrence.start);
    const last = addDays(keyOfUtc(occurrence.end), -1);
    return first === last
      ? dayLabel(first, "EEEE, d MMMM yyyy")
      : `${dayLabel(first, "d MMM")} – ${dayLabel(last, "d MMM yyyy")}`;
  }
  const day = dayLabel(keyIn(occurrence.start, timeZone), "EEE d MMM yyyy");
  return `${day}, ${clock(occurrence.start, timeZone)}–${clock(occurrence.end, timeZone)}`;
}

/** An event in a calendar the person may only see. */
export function ReadOnlyEvent({
  occurrence,
  calendar,
  timeZone,
}: {
  occurrence: Occurrence;
  calendar?: VisibleCalendar;
  timeZone: string;
}) {
  const colors = useColors();
  const dark = useIsDark();
  const tone = calendar ? hueColors(hueOf(calendar.color), dark) : null;
  return (
    <>
      <Stack.Screen
        options={{
          title: occurrence.kind === "birthday" ? "Birthday" : "Event",
        }}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: colors.fg }]}>
          {occurrence.title}
        </Text>
        <Text style={[styles.when, { color: colors.fgMuted }]}>
          {whenLabel(occurrence, timeZone)}
        </Text>
        {occurrence.location ? (
          <View style={styles.row}>
            <Icon name="place" color={colors.fgSubtle} size={18} />
            <Text style={[styles.body, { color: colors.fg }]}>
              {occurrence.location}
            </Text>
            <PlaceLink place={occurrence.location} />
          </View>
        ) : null}
        {occurrence.notes ? <NotesView notes={occurrence.notes} /> : null}
        {calendar && tone ? (
          <View style={styles.row}>
            <Dot color={tone.dot} />
            <Text style={[styles.meta, { color: colors.fgMuted }]}>
              {calendar.name} · {calendar.ownerName}
            </Text>
          </View>
        ) : null}
        <View style={styles.row}>
          <Icon name="lock" color={colors.fgSubtle} size={16} />
          <Text style={[styles.meta, { color: colors.fgSubtle }]}>
            {calendar?.feed
              ? "This calendar comes from a link. Change its events at the source."
              : "You can see this calendar but not change it."}
          </Text>
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14 },
  title: { fontFamily: fonts.semibold, fontSize: 22 },
  when: { fontFamily: fonts.body, fontSize: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  body: { flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  meta: { flex: 1, fontFamily: fonts.body, fontSize: 14 },
});
