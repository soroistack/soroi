import { useEffect, useState } from "react";
import { selectionAsync } from "expo-haptics";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  addDays,
  dayLabel,
  dayOf,
  entryMs,
  formatHours,
  mondayOf,
  weekLabel,
} from "~/features/clock/clock";
import { useNow } from "~/features/clock/use-now";
import { EntryRow } from "~/features/entry/components/EntryRow";
import { SyncNote } from "~/features/sync/components/SyncNote";
import { useData } from "~/features/sync/data";
import { loadWeek } from "~/features/sync/engine";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Icon } from "~/features/ui/components/Icon";
import { SectionLabel } from "~/features/ui/components/SectionLabel";

/** The person's own entries of one week, day by day. */
export function WeekScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const data = useData();
  const now = useNow(Boolean(data.running));
  const today = dayOf(new Date(now));
  const [monday, setMonday] = useState(() => mondayOf(today));
  const end = addDays(monday, 7);
  const entries = data.entries.filter((entry) => {
    const day = dayOf(entry.startedAt);
    return day >= monday && day < end;
  });
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, 6 - i))
    .filter((day) => day <= today)
    .map((day) => ({
      day,
      entries: entries.filter((entry) => dayOf(entry.startedAt) === day),
    }));
  const total = entries.reduce((sum, entry) => sum + entryMs(entry, now), 0);
  const thisWeek = monday === mondayOf(today);
  const loaded = !data.range || monday >= data.range.from;

  useEffect(() => loadWeek(monday), [monday]);

  function move(weeks: number) {
    void selectionAsync();
    setMonday(addDays(monday, weeks * 7));
  }

  return (
    <View style={styles.screen}>
      <View style={styles.nav}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous week"
          hitSlop={8}
          onPress={() => move(-1)}
          style={styles.arrow}
        >
          <Icon name="back" color={colors.fgMuted} size={18} />
        </Pressable>
        <View style={styles.title}>
          <Text style={[styles.week, { color: colors.fg }]}>
            {thisWeek ? "This week" : weekLabel(monday)}
          </Text>
          <Text style={[styles.total, { color: colors.fgMuted }]}>
            {formatHours(total)}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next week"
          accessibilityState={{ disabled: thisWeek }}
          disabled={thisWeek}
          hitSlop={8}
          onPress={() => move(1)}
          style={[styles.arrow, thisWeek && { opacity: 0.3 }]}
        >
          <Icon name="forward" color={colors.fgMuted} size={18} />
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 96 },
        ]}
      >
        <SyncNote />
        {!loaded && !entries.length ? (
          <Text style={[styles.empty, { color: colors.fgSubtle }]}>
            {data.status.online === false
              ? "Offline. This week loads when you are back online."
              : "Loading this week…"}
          </Text>
        ) : null}
        {days.map(({ day, entries: list }) =>
          list.length || day === today ? (
            <View key={day}>
              <SectionLabel
                label={dayLabel(day, today)}
                value={formatHours(
                  list.reduce((sum, entry) => sum + entryMs(entry, now), 0),
                )}
              />
              {list.length ? (
                list.map((entry) => (
                  <EntryRow
                    key={entry.id}
                    entry={entry}
                    project={data.projects.find(
                      (item) => item.id === entry.projectId,
                    )}
                    now={now}
                  />
                ))
              ) : (
                <Text style={[styles.empty, { color: colors.fgSubtle }]}>
                  Nothing yet.
                </Text>
              )}
            </View>
          ) : null,
        )}
      </ScrollView>
      <View
        style={[
          styles.bottom,
          { paddingBottom: insets.bottom + 12, backgroundColor: colors.canvas },
        ]}
      >
        <Button
          label="Add entry"
          kind="primary"
          onPress={() =>
            router.push({
              pathname: "/entry",
              params: { day: thisWeek ? today : addDays(monday, 4) },
            })
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  arrow: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { flex: 1, alignItems: "center", gap: 2 },
  week: { fontFamily: fonts.semibold, fontSize: 16 },
  total: { fontFamily: fonts.mono, fontSize: 13 },
  content: { paddingHorizontal: 16, gap: 4 },
  empty: { fontFamily: fonts.body, fontSize: 14, paddingVertical: 8 },
  bottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
});
