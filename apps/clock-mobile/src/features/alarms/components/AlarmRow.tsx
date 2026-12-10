import type { Alarm } from "~/features/alarms/alarm";
import { selectionAsync } from "expo-haptics";
import { StyleSheet, Switch, Text, View } from "react-native";
import { formatTime, repeatLabel } from "~/features/alarms/alarm";
import { fonts, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

export function AlarmRow({
  alarm,
  onPress,
  onToggle,
}: {
  alarm: Alarm;
  onPress: () => void;
  onToggle: (enabled: boolean) => void;
}) {
  const colors = useColors();
  const time = formatTime(alarm.hour, alarm.minute);
  const detail = [alarm.label, repeatLabel(alarm.days)]
    .filter(Boolean)
    .join(" · ");
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={`${time}, ${detail}`}
      onPress={onPress}
      style={styles.row}
    >
      <View style={styles.text}>
        <Text
          style={[
            styles.time,
            { color: alarm.enabled ? colors.fg : colors.fgSubtle },
          ]}
        >
          {time}
        </Text>
        <Text
          numberOfLines={1}
          style={[
            styles.detail,
            { color: alarm.enabled ? colors.fgMuted : colors.fgSubtle },
          ]}
        >
          {detail}
        </Text>
      </View>
      <Switch
        accessibilityLabel={`Alarm at ${time}`}
        value={alarm.enabled}
        onValueChange={(next) => {
          void selectionAsync();
          onToggle(next);
        }}
        trackColor={{ false: colors.raised, true: colors.accent }}
        thumbColor={colors.selected}
        ios_backgroundColor={colors.raised}
      />
    </PressScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
  },
  text: { flex: 1, gap: 2 },
  time: {
    fontFamily: fonts.mono,
    fontSize: 44,
    letterSpacing: -1,
    fontVariant: ["tabular-nums"],
  },
  detail: { fontFamily: fonts.body, fontSize: 14 },
});
