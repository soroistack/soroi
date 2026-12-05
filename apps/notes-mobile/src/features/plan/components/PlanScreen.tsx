import type { PagePlan, PageWhen } from "~/features/plan/plan";
import { selectionAsync } from "expo-haptics";
import { useLocalSearchParams } from "expo-router";
import { Alert, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChipButton } from "~/features/plan/components/ChipButton";
import { ClearButton } from "~/features/plan/components/ClearButton";
import { DateField } from "~/features/plan/components/DateField";
import { PlanRow } from "~/features/plan/components/PlanRow";
import { RemindChoices } from "~/features/plan/components/RemindChoices";
import {
  clockKey,
  dayKey,
  localDate,
  tidyPlan,
  whenLabel,
} from "~/features/plan/plan";
import { allowReminders } from "~/features/plan/reminders";
import { editPage } from "~/features/store/db";
import { usePage } from "~/features/store/use-pages";
import { useSyncState } from "~/features/sync/sync-state";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";

const onDay = (date: Date): PageWhen => ({
  date: dayKey(date),
  time: null,
  endDate: null,
  endTime: null,
  remind: null,
});

function nextHour() {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return clockKey(d);
}

function plusHour(clock: string) {
  const [h, m] = clock.split(":").map(Number);
  return clockKey(new Date(2000, 0, 1, Math.min(h! + 1, 23), m));
}

/** The date, time, reminder and task box of a page. Every change saves at once. */
export function PlanScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const page = usePage(id);
  const sync = useSyncState();
  if (!page) return null;

  const when = page.plan?.when ?? null;
  const done = page.plan?.done ?? null;

  function save(plan: PagePlan) {
    editPage(id, { plan: tidyPlan(plan) });
  }
  const setWhen = (next: PageWhen | null) => save({ when: next, done });
  const patch = (fields: Partial<PageWhen>) =>
    when && setWhen({ ...when, ...fields });

  async function remind(minutes: number | null) {
    patch({ remind: minutes });
    if (minutes !== null && !(await allowReminders())) {
      Alert.alert(
        "Notifications are off",
        "Turn on notifications for Notes in the phone settings to get the reminder.",
      );
    }
  }

  const today = new Date();
  const tomorrow = new Date(today.getTime() + 86_400_000);
  const connected = sync.account && !sync.signedOut;

  return (
    <View style={[styles.content, { paddingBottom: insets.bottom + 20 }]}>
      <View style={styles.head}>
        <Text style={[styles.heading, { color: colors.fg }]}>
          {when ? whenLabel(when) : "Date"}
        </Text>
        <Text
          numberOfLines={1}
          style={[styles.title, { color: colors.fgMuted }]}
        >
          {page.title.trim() || "Untitled"}
        </Text>
      </View>

      <View style={[styles.group, { backgroundColor: colors.canvas }]}>
        <PlanRow icon="calendar" label="Day">
          {when ? (
            <DateField
              mode="date"
              value={localDate(when.date)}
              label={localDate(when.date).toLocaleDateString("en-GB", {
                weekday: "short",
                day: "numeric",
                month: "short",
              })}
              onChange={(d) => patch({ date: dayKey(d) })}
            />
          ) : (
            <>
              <ChipButton label="Today" onPress={() => setWhen(onDay(today))} />
              <ChipButton
                label="Tomorrow"
                onPress={() => setWhen(onDay(tomorrow))}
              />
              <DateField
                mode="date"
                value={today}
                label="Other"
                onChange={(d) => setWhen(onDay(d))}
              />
            </>
          )}
        </PlanRow>

        {when ? (
          <PlanRow icon="clock" label={when.time ? "Starts" : "Time"}>
            {when.time ? (
              <>
                <DateField
                  mode="time"
                  value={localDate(when.date, when.time)}
                  label={when.time}
                  onChange={(d) => patch({ time: clockKey(d) })}
                />
                <ClearButton
                  label="All day"
                  onPress={() => patch({ time: null, endTime: null })}
                />
              </>
            ) : (
              <ChipButton
                label="Add time"
                onPress={() => patch({ time: nextHour() })}
              />
            )}
          </PlanRow>
        ) : null}

        {when?.time ? (
          <PlanRow icon="clock" label="Ends">
            {when.endTime ? (
              <>
                <DateField
                  mode="time"
                  value={localDate(when.date, when.endTime)}
                  label={when.endTime}
                  onChange={(d) =>
                    patch({ endDate: when.date, endTime: clockKey(d) })
                  }
                />
                <ClearButton
                  label="No end time"
                  onPress={() => patch({ endDate: null, endTime: null })}
                />
              </>
            ) : (
              <ChipButton
                label="Add end"
                onPress={() =>
                  patch({
                    endDate: when.date,
                    endTime: plusHour(when.time as string),
                  })
                }
              />
            )}
          </PlanRow>
        ) : when ? (
          <PlanRow icon="calendar" label="Last day">
            {when.endDate ? (
              <>
                <DateField
                  mode="date"
                  value={localDate(when.endDate)}
                  label={localDate(when.endDate).toLocaleDateString("en-GB", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  })}
                  onChange={(d) => patch({ endDate: dayKey(d) })}
                />
                <ClearButton
                  label="One day only"
                  onPress={() => patch({ endDate: null })}
                />
              </>
            ) : (
              <ChipButton
                label="Add days"
                onPress={() => {
                  const next = localDate(when.date);
                  next.setDate(next.getDate() + 1);
                  patch({ endDate: dayKey(next) });
                }}
              />
            )}
          </PlanRow>
        ) : null}
      </View>

      {when ? (
        <View
          style={[
            styles.group,
            styles.stack,
            { backgroundColor: colors.canvas },
          ]}
        >
          <Text style={[styles.label, { color: colors.fg }]}>Remind me</Text>
          <RemindChoices value={when.remind} onChange={(m) => void remind(m)} />
        </View>
      ) : null}

      <View style={[styles.group, { backgroundColor: colors.canvas }]}>
        <PlanRow icon={done ? "taskDone" : "task"} label="Task">
          <Switch
            value={done !== null}
            onValueChange={(on) => {
              void selectionAsync();
              save({ when, done: on ? false : null });
            }}
            trackColor={{ true: colors.accent, false: colors.raised }}
            thumbColor={colors.surface}
          />
        </PlanRow>
      </View>

      <Text style={[styles.note, { color: colors.fgSubtle }]}>
        {connected
          ? "A page with a date shows on its day in Soroi Calendar."
          : "Connect to Soroi in Settings to see dated pages in Soroi Calendar."}
      </Text>

      {when ? (
        <Button
          label="Remove date"
          kind="danger"
          onPress={() => setWhen(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingTop: 28, gap: 16 },
  head: { gap: 4 },
  heading: { fontFamily: fonts.display, fontSize: 24, lineHeight: 32 },
  title: { fontFamily: fonts.body, fontSize: 15 },
  group: {
    borderRadius: radius.panel,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  stack: { paddingVertical: 14, gap: 12 },
  label: { fontFamily: fonts.body, fontSize: 16 },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
});
