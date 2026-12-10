import { router } from "expo-router";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  firstRing,
  formatTime,
  untilLabel,
  WEEK,
  isoWeekday,
} from "~/features/alarms/alarm";
import { AlarmRow } from "~/features/alarms/components/AlarmRow";
import { IssueNotice } from "~/features/alarms/components/IssueNotice";
import { useAlarmIssues } from "~/features/alarms/permissions";
import { setEnabled, useAlarms } from "~/features/alarms/store";
import { useNow } from "~/features/alarms/use-now";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { HeaderButton } from "~/features/ui/components/HeaderButton";

export function AlarmsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const alarms = useAlarms();
  const now = useNow();
  const { issues, refresh } = useAlarmIssues();
  const first = firstRing(alarms, now);
  const day = first ? WEEK[isoWeekday(first.at) - 1]?.[2] : undefined;
  const summary = first
    ? `Next: ${day} ${formatTime(first.alarm.hour, first.alarm.minute)}, ${untilLabel(first.at, now)}`
    : alarms.length > 0
      ? "All alarms are off"
      : "";

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.fg }]}>Alarms</Text>
        <View style={styles.actions}>
          <HeaderButton
            icon="settings"
            label="Settings"
            onPress={() => router.push("/settings")}
          />
          <HeaderButton
            icon="add"
            label="New alarm"
            onPress={() => router.push("/alarm")}
          />
        </View>
      </View>
      {summary ? (
        <Text style={[styles.summary, { color: colors.fgMuted }]}>
          {summary}
        </Text>
      ) : null}
      {issues.length > 0 ? (
        <View style={styles.issues}>
          {issues.map((issue) => (
            <IssueNotice key={issue.key} issue={issue} onFixed={refresh} />
          ))}
        </View>
      ) : null}
      <FlatList
        data={alarms}
        keyExtractor={(alarm) => alarm.id}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: insets.bottom + 24 },
          alarms.length === 0 && styles.emptyList,
        ]}
        renderItem={({ item }) => (
          <AlarmRow
            alarm={item}
            onPress={() =>
              router.push({ pathname: "/alarm", params: { id: item.id } })
            }
            onToggle={(enabled) => void setEnabled(item.id, enabled)}
          />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={[styles.emptyText, { color: colors.fgMuted }]}>
              No alarms yet
            </Text>
            <Button
              label="New alarm"
              kind="primary"
              onPress={() => router.push("/alarm")}
            />
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 20 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 44,
  },
  title: { fontFamily: fonts.semibold, fontSize: 22 },
  actions: { flexDirection: "row", gap: 4 },
  summary: { fontFamily: fonts.body, fontSize: 14, paddingTop: 2 },
  issues: { gap: 8, paddingTop: 16 },
  list: { paddingTop: 8 },
  emptyList: { flexGrow: 1, justifyContent: "center" },
  empty: { alignItems: "center", gap: 16, paddingBottom: 80 },
  emptyText: { fontFamily: fonts.body, fontSize: 15 },
});
