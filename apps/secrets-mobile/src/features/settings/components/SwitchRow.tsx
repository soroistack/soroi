import { StyleSheet, Switch, Text, View } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";

export function SwitchRow({
  label,
  description,
  value,
  onChange,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const colors = useColors();
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text style={[styles.label, { color: colors.fg }]}>{label}</Text>
        {description ? (
          <Text style={[styles.description, { color: colors.fgSubtle }]}>
            {description}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.raised, true: colors.accent }}
        thumbColor={colors.canvas}
        ios_backgroundColor={colors.raised}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  text: { flex: 1, gap: 2 },
  label: { fontFamily: fonts.medium, fontSize: 15 },
  description: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
});
