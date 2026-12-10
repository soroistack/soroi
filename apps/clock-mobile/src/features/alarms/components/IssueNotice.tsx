import type { AlarmIssue } from "~/features/alarms/permissions";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

/** One thing that stops alarms from ringing, with the button that fixes it. */
export function IssueNotice({
  issue,
  onFixed,
}: {
  issue: AlarmIssue;
  onFixed: () => void;
}) {
  const colors = useColors();
  return (
    <View style={[styles.notice, { backgroundColor: colors.warnSoft }]}>
      <Icon name="warn" color={colors.warn} size={18} />
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.fg }]}>{issue.title}</Text>
        <Text style={[styles.detail, { color: colors.fgMuted }]}>
          {issue.detail}
        </Text>
      </View>
      {issue.action ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => void issue.fix().then(onFixed)}
          style={({ pressed }) => [
            styles.action,
            { backgroundColor: pressed ? colors.selected : colors.raised },
          ]}
        >
          <Text style={[styles.actionLabel, { color: colors.fg }]}>
            {issue.action}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: radius.panel,
  },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.medium, fontSize: 14 },
  detail: { fontFamily: fonts.body, fontSize: 13 },
  action: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: radius.control,
    justifyContent: "center",
  },
  actionLabel: { fontFamily: fonts.medium, fontSize: 14 },
});
