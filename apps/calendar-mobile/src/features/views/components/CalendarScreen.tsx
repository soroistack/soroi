import type { DayItem } from "~/features/views/items";
import { useMemo, useState } from "react";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { router } from "expo-router";
import { Alert, RefreshControl, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "~/features/account/session";
import {
  phoneTimeZone,
  useAgenda,
  useCalendars,
  useSetPlan,
} from "~/features/api/queries";
import { AppHeader } from "~/features/shell/components/AppHeader";
import { easeOut, fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { HeaderButton } from "~/features/ui/components/HeaderButton";
import { ScreenState } from "~/features/ui/components/ScreenState";
import { SectionLabel } from "~/features/ui/components/SectionLabel";
import { TextHeaderButton } from "~/features/ui/components/TextHeaderButton";
import { DayItemRow } from "~/features/views/components/DayItemRow";
import { MonthGrid } from "~/features/views/components/MonthGrid";
import { dayList, step, todayIn, viewDays } from "~/features/views/days";
import { dayLabel } from "~/features/views/format";
import { itemsByDay } from "~/features/views/items";
import { useWidgetSync } from "~/features/widget/sync";

/** The month with dots, and the picked day's events, Notes pages and holidays below it. */
export function CalendarScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { account } = useSession();
  const timeZone = phoneTimeZone();
  const today = todayIn(timeZone);
  const [selected, setSelected] = useState(today);
  const range = viewDays("month", selected);
  const calendars = useCalendars();
  const agenda = useAgenda({ ...range, timeZone });
  const setPlan = useSetPlan();
  useWidgetSync();

  const items = useMemo(() => {
    if (!agenda.data || !calendars.data) return null;
    return itemsByDay(
      agenda.data,
      {
        calendars: calendars.data.calendars,
        notesActive: calendars.data.notesActive,
        holidaysActive: calendars.data.holidays.active,
      },
      range.start,
      range.end,
      timeZone,
    );
  }, [agenda.data, calendars.data, range.start, range.end, timeZone]);

  function open(item: DayItem) {
    if (item.type !== "event") return;
    router.push({
      pathname: "/event",
      params: { id: item.occurrence.id },
    });
  }

  function toggle(item: DayItem) {
    if (item.type !== "task") return;
    const { when, done, undated } = item.task;
    setPlan.mutate(
      {
        pageId: item.task.pageId,
        when: undated
          ? null
          : {
              date: when.date,
              time: when.time,
              endDate: when.endDate,
              endTime: when.endTime,
            },
        done: !done,
        today,
      },
      {
        onSuccess: () =>
          void notificationAsync(NotificationFeedbackType.Success),
        onError: (error) => Alert.alert("Could not change", error.message),
      },
    );
  }

  const header = (
    <AppHeader
      subtitle={account?.email}
      actions={
        <>
          <HeaderButton
            icon="calendars"
            label="Calendars"
            onPress={() => router.push("/calendars")}
          />
          <HeaderButton
            icon="settings"
            label="Settings"
            onPress={() => router.push("/settings")}
          />
        </>
      }
    />
  );

  if (!items) {
    const error = calendars.error ?? agenda.error;
    return (
      <View style={styles.screen}>
        {header}
        <ScreenState
          error={error}
          onRetry={() => {
            void calendars.refetch();
            void agenda.refetch();
          }}
        />
      </View>
    );
  }

  const dayItems = items.get(selected) ?? [];

  return (
    <View style={styles.screen}>
      {header}
      <Animated.FlatList
        data={dayItems}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: insets.bottom + 96 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={agenda.isRefetching && !agenda.isPlaceholderData}
            onRefresh={() => {
              void calendars.refetch();
              void agenda.refetch();
            }}
            tintColor={colors.accent}
          />
        }
        ListHeaderComponent={
          <>
            <View style={styles.monthBar}>
              <Text style={[styles.month, { color: colors.fg }]}>
                {dayLabel(selected, "MMMM yyyy")}
              </Text>
              {selected !== today ? (
                <TextHeaderButton
                  label="Today"
                  onPress={() => setSelected(today)}
                />
              ) : null}
              <HeaderButton
                icon="back"
                label="Last month"
                onPress={() => setSelected(step("month", selected, -1))}
              />
              <HeaderButton
                icon="forward"
                label="Next month"
                onPress={() => setSelected(step("month", selected, 1))}
              />
            </View>
            <MonthGrid
              days={dayList(range.start, range.end)}
              month={selected.slice(0, 7)}
              today={today}
              selected={selected}
              items={items}
              onSelect={setSelected}
            />
            <SectionLabel
              label={dayLabel(selected, "EEEE, d MMMM")}
              value={dayItems.length ? String(dayItems.length) : undefined}
            />
          </>
        }
        ListEmptyComponent={
          <Text style={[styles.empty, { color: colors.fgSubtle }]}>
            Nothing on this day.
          </Text>
        }
        renderItem={({ item }) => (
          <Animated.View
            entering={FadeIn.duration(200).easing(easeOut)}
            style={styles.item}
          >
            <DayItemRow
              item={item}
              onPress={item.type === "event" ? () => open(item) : undefined}
              onToggleTask={
                item.type === "task" ? () => toggle(item) : undefined
              }
            />
          </Animated.View>
        )}
      />
      <View
        style={[
          styles.bottom,
          { paddingBottom: insets.bottom + 12, backgroundColor: colors.canvas },
        ]}
      >
        <Button
          label="New event"
          kind="primary"
          onPress={() =>
            router.push({ pathname: "/event", params: { day: selected } })
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { paddingHorizontal: 16, paddingTop: 4 },
  monthBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingBottom: 4,
  },
  month: { flex: 1, fontFamily: fonts.semibold, fontSize: 20 },
  empty: { fontFamily: fonts.body, fontSize: 15, paddingVertical: 12 },
  item: { marginBottom: 6 },
  bottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
});
