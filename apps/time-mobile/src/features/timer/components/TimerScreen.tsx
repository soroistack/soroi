import { router } from "expo-router";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "~/features/account/session";
import { dayOf, entryMs, formatHours, mondayOf } from "~/features/clock/clock";
import { useNow } from "~/features/clock/use-now";
import { EntryRow } from "~/features/entry/components/EntryRow";
import { AppHeader } from "~/features/shell/components/AppHeader";
import { SyncNote } from "~/features/sync/components/SyncNote";
import { useData } from "~/features/sync/data";
import { sync } from "~/features/sync/engine";
import { useColors } from "~/features/theme/theme";
import { RecentRow } from "~/features/timer/components/RecentRow";
import { TimerPanel } from "~/features/timer/components/TimerPanel";
import { HeaderButton } from "~/features/ui/components/HeaderButton";
import { SectionLabel } from "~/features/ui/components/SectionLabel";

export function TimerScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { account } = useSession();
  const data = useData();
  const now = useNow(Boolean(data.running));
  const today = dayOf(new Date());
  const monday = mondayOf(today);
  const todays = data.entries.filter(
    (entry) => dayOf(entry.startedAt) === today,
  );
  const weekMs = data.entries
    .filter((entry) => dayOf(entry.startedAt) >= monday)
    .reduce((sum, entry) => sum + entryMs(entry, now), 0);
  const todayMs = todays.reduce((sum, entry) => sum + entryMs(entry, now), 0);
  const project = (id: string | null) =>
    id ? data.projects.find((item) => item.id === id) : undefined;
  const running = data.running;
  const recent = data.recent.filter(
    (item) =>
      !running ||
      item.description !== running.description ||
      item.projectId !== running.projectId,
  );

  return (
    <View style={styles.screen}>
      <AppHeader
        subtitle={account?.workspace}
        actions={
          <>
            <HeaderButton
              icon="week"
              label="Week"
              onPress={() => router.push("/week")}
            />
            <HeaderButton
              icon="questions"
              label={
                data.unread ? `Questions, ${data.unread} new` : "Questions"
              }
              badge={data.unread > 0}
              onPress={() => router.push("/questions")}
            />
            <HeaderButton
              icon="settings"
              label="Settings"
              onPress={() => router.push("/settings")}
            />
          </>
        }
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 24 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={() => void sync()}
            tintColor={colors.accent}
          />
        }
      >
        <SyncNote />
        <TimerPanel />
        {recent.length ? (
          <View>
            <SectionLabel label="Recent" />
            {recent.slice(0, 5).map((item) => (
              <RecentRow
                key={`${item.description}|${item.projectId}`}
                item={item}
                project={project(item.projectId)}
              />
            ))}
          </View>
        ) : null}
        <View>
          <SectionLabel
            label="Today"
            value={`${formatHours(todayMs)} · week ${formatHours(weekMs)}`}
          />
          {todays.map((entry) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              project={project(entry.projectId)}
              now={now}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 8, gap: 12 },
});
