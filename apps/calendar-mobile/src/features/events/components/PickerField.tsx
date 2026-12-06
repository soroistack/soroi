import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import { Platform, Pressable, StyleSheet, Text } from "react-native";
import { fonts, radius, useColors, useIsDark } from "~/features/theme/theme";
import { dayLabel } from "~/features/views/format";

type Mode = "date" | "time";

const pad = (n: number) => String(n).padStart(2, "0");

// The picker works on a local Date. Only its wall-clock parts matter here.
function toDate(mode: Mode, value: string) {
  if (mode === "date") {
    const [y, m, d] = value.split("-").map(Number) as [number, number, number];
    return new Date(y, m - 1, d, 12);
  }
  const [h, min] = value.split(":").map(Number) as [number, number];
  const date = new Date();
  date.setHours(h, min, 0, 0);
  return date;
}

function fromDate(mode: Mode, date: Date) {
  return mode === "date"
    ? `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    : `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A date ("2026-12-04") or a time ("09:30") from the system picker. iOS shows it inline, Android in a dialog. */
export function PickerField({
  mode,
  value,
  onChange,
  label,
}: {
  mode: Mode;
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  const colors = useColors();
  const dark = useIsDark();
  const date = toDate(mode, value);

  if (Platform.OS === "ios") {
    return (
      <DateTimePicker
        accessibilityLabel={label}
        value={date}
        mode={mode}
        display="compact"
        minuteInterval={5}
        accentColor={colors.accent}
        themeVariant={dark ? "dark" : "light"}
        onValueChange={(_, picked) => onChange(fromDate(mode, picked))}
      />
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() =>
        DateTimePickerAndroid.open({
          value: date,
          mode,
          is24Hour: true,
          onValueChange: (_, picked) => onChange(fromDate(mode, picked)),
        })
      }
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: pressed ? colors.selected : colors.raised },
      ]}
    >
      <Text
        style={[
          styles.value,
          { color: colors.fg },
          mode === "time" && { fontFamily: fonts.mono },
        ]}
      >
        {mode === "date" ? dayLabel(value, "EEE d MMM yyyy") : value}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: radius.chip,
    justifyContent: "center",
  },
  value: { fontFamily: fonts.medium, fontSize: 15 },
});
