import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import { selectionAsync } from "expo-haptics";
import { Platform, StyleSheet, Text } from "react-native";
import { fonts, radius, useColors, useIsDark } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

type Props = {
  value: Date;
  mode: "date" | "time";
  label: string;
  onChange: (date: Date) => void;
};

/** A day or a time. iOS shows its compact picker; Android opens the system dialog from a chip. */
export function DateField({ value, mode, label, onChange }: Props) {
  const colors = useColors();
  const dark = useIsDark();

  if (Platform.OS === "ios") {
    return (
      <DateTimePicker
        value={value}
        mode={mode}
        display="compact"
        accentColor={colors.accent}
        themeVariant={dark ? "dark" : "light"}
        locale="en-GB"
        minuteInterval={5}
        onChange={(event, date) => {
          if (event.type === "set" && date) onChange(date);
        }}
      />
    );
  }

  return (
    <PressScale
      accessibilityRole="button"
      onPress={() => {
        void selectionAsync();
        DateTimePickerAndroid.open({
          value,
          mode,
          is24Hour: true,
          onChange: (event, date) => {
            if (event.type === "set" && date) onChange(date);
          },
        });
      }}
      style={[styles.chip, { backgroundColor: colors.raised }]}
    >
      <Text style={[styles.text, { color: colors.fg }]}>{label}</Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.control,
  },
  text: { fontFamily: fonts.medium, fontSize: 16 },
});
