import { StyleSheet, Text, View } from "react-native";
import { localToday } from "~/features/entries/days";
import { fonts, useColors } from "~/features/theme/theme";
import { Choice } from "~/features/ui/components/Choice";
import { Field } from "~/features/ui/components/Field";

function yesterday() {
  const day = new Date();
  day.setDate(day.getDate() - 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

/** Today and yesterday are one tap. Any other day is typed as 2026-12-04. */
export function DayField({
  value,
  onChange,
}: {
  value: string;
  onChange: (day: string) => void;
}) {
  const colors = useColors();
  const today = localToday();
  const before = yesterday();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.fgMuted }]}>Date</Text>
      <View style={styles.row}>
        <Choice
          label="Today"
          selected={value === today}
          onPress={() => onChange(today)}
        />
        <Choice
          label="Yesterday"
          selected={value === before}
          onPress={() => onChange(before)}
        />
        <View style={styles.input}>
          <Field
            value={value}
            onChangeText={onChange}
            placeholder="2026-12-04"
            keyboardType="numbers-and-punctuation"
            maxLength={10}
            accessibilityLabel="Date"
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  label: { fontFamily: fonts.medium, fontSize: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  input: { flex: 1 },
});
