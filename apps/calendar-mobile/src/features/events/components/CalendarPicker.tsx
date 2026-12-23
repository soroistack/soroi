import type { VisibleCalendar } from "~/features/api/types";
import { selectionAsync } from "expo-haptics";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { hueColors, hueOf } from "~/features/calendars/colors";
import { fonts, radius, useColors, useIsDark } from "~/features/theme/theme";
import { Dot } from "~/features/ui/components/Dot";

/** The calendars a person may add to. Others' calendars show their owner. */
export function CalendarPicker({
  calendars,
  value,
  onChange,
}: {
  calendars: VisibleCalendar[];
  value: string;
  onChange: (calendarId: string) => void;
}) {
  const colors = useColors();
  const dark = useIsDark();
  return (
    <View style={styles.wrap}>
      {calendars.map((calendar) => {
        const on = calendar.id === value;
        return (
          <Pressable
            key={calendar.id}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => {
              void selectionAsync();
              onChange(calendar.id);
            }}
            style={[
              styles.choice,
              { backgroundColor: on ? colors.selected : colors.surface },
            ]}
          >
            <Dot color={hueColors(hueOf(calendar.color), dark).dot} />
            <Text
              numberOfLines={1}
              style={[styles.label, { color: on ? colors.fg : colors.fgMuted }]}
            >
              {calendar.role === "owner"
                ? calendar.name
                : `${calendar.name} · ${calendar.ownerName}`}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 36,
    maxWidth: "100%",
    paddingHorizontal: 12,
    borderRadius: radius.chip,
  },
  label: { flexShrink: 1, fontFamily: fonts.medium, fontSize: 15 },
});
