import { StyleSheet, Text, View } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";

/** A small heading over a list, with an optional value on the right, as in Soroi Desktop. */
export function SectionLabel({
  label,
  value,
}: {
  label: string;
  value?: string;
}) {
  const colors = useColors();
  return (
    <View style={styles.row}>
      <Text style={[styles.label, { color: colors.fgMuted }]}>{label}</Text>
      {value ? (
        <Text style={[styles.value, { color: colors.fgSubtle }]}>{value}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 16,
    paddingBottom: 6,
    paddingHorizontal: 12,
  },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  value: { fontFamily: fonts.mono, fontSize: 13 },
});
