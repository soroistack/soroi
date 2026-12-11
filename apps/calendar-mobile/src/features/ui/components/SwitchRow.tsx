import type { ReactNode } from "react";
import { selectionAsync } from "expo-haptics";
import { StyleSheet, Switch, Text, View } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";

/** A flat row with a label and an on/off switch. */
export function SwitchRow({
  label,
  detail,
  lead,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  detail?: string;
  lead?: ReactNode;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  const colors = useColors();
  return (
    <View style={styles.row}>
      {lead}
      <View style={styles.text}>
        <Text numberOfLines={1} style={[styles.label, { color: colors.fg }]}>
          {label}
        </Text>
        {detail ? (
          <Text
            numberOfLines={1}
            style={[styles.detail, { color: colors.fgSubtle }]}
          >
            {detail}
          </Text>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        disabled={disabled}
        onValueChange={(next) => {
          void selectionAsync();
          onChange(next);
        }}
        trackColor={{ false: colors.raised, true: colors.accent }}
        thumbColor={colors.selected}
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
    minHeight: 48,
  },
  text: { flex: 1, gap: 2 },
  label: { fontFamily: fonts.medium, fontSize: 15 },
  detail: { fontFamily: fonts.body, fontSize: 13 },
});
