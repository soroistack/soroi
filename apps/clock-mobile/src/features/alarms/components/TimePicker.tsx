import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import { Platform, Pressable, StyleSheet, Text } from "react-native";
import { formatTime } from "~/features/alarms/alarm";
import { fonts, useColors, useIsDark } from "~/features/theme/theme";

/** A wheel on iOS. On Android the big time opens the system clock dialog. */
export function TimePicker({
  hour,
  minute,
  onChange,
}: {
  hour: number;
  minute: number;
  onChange: (hour: number, minute: number) => void;
}) {
  const colors = useColors();
  const dark = useIsDark();
  const value = new Date(2000, 0, 1, hour, minute);

  if (Platform.OS === "ios")
    return (
      <DateTimePicker
        accessibilityLabel="Time"
        value={value}
        mode="time"
        display="spinner"
        locale="en-GB"
        textColor={colors.fg}
        themeVariant={dark ? "dark" : "light"}
        onValueChange={(_, picked) =>
          onChange(picked.getHours(), picked.getMinutes())
        }
        style={styles.wheel}
      />
    );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Time ${formatTime(hour, minute)}`}
      onPress={() =>
        DateTimePickerAndroid.open({
          value,
          mode: "time",
          is24Hour: true,
          onValueChange: (_, picked) =>
            onChange(picked.getHours(), picked.getMinutes()),
        })
      }
      style={({ pressed }) => [styles.big, pressed && { opacity: 0.6 }]}
    >
      <Text style={[styles.time, { color: colors.fg }]}>
        {formatTime(hour, minute)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wheel: { alignSelf: "center" },
  big: { alignItems: "center", paddingVertical: 8 },
  time: {
    fontFamily: fonts.mono,
    fontSize: 72,
    letterSpacing: -2,
    fontVariant: ["tabular-nums"],
  },
});
