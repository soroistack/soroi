import type { DayKey } from "~/features/views/days";
import type { DayItem } from "~/features/views/items";
import { StyleSheet, Text, View } from "react-native";
import { fonts, useColors, useIsDark } from "~/features/theme/theme";
import { DayCell } from "~/features/views/components/DayCell";
import { dayDots } from "~/features/views/item-colors";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

/** Weeks from Monday, as on the web. Days of the next and last month are dimmed. */
export function MonthGrid({
  days,
  month,
  today,
  selected,
  items,
  onSelect,
}: {
  days: DayKey[];
  month: string;
  today: DayKey;
  selected: DayKey;
  items: Map<DayKey, DayItem[]>;
  onSelect: (day: DayKey) => void;
}) {
  const colors = useColors();
  const dark = useIsDark();
  const weeks = Array.from({ length: Math.ceil(days.length / 7) }, (_, i) =>
    days.slice(i * 7, i * 7 + 7),
  );
  return (
    <View style={styles.grid}>
      <View style={styles.week}>
        {WEEKDAYS.map((label, index) => (
          <Text
            key={index}
            style={[styles.weekday, { color: colors.fgSubtle }]}
          >
            {label}
          </Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]} style={styles.week}>
          {week.map((day) => (
            <DayCell
              key={day}
              date={day}
              label={String(Number(day.slice(8)))}
              dots={dayDots(items.get(day) ?? [], dark)}
              inMonth={day.startsWith(month)}
              today={day === today}
              selected={day === selected}
              onPress={onSelect}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: 2 },
  week: { flexDirection: "row", gap: 2 },
  weekday: {
    flex: 1,
    textAlign: "center",
    fontFamily: fonts.medium,
    fontSize: 12,
    paddingVertical: 6,
  },
});
