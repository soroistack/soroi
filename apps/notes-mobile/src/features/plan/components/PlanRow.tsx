import type { ReactNode } from "react";
import type { IconName } from "~/features/ui/components/Icon";
import { StyleSheet, Text, View } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

type Props = { icon: IconName; label: string; children: ReactNode };

export function PlanRow({ icon, label, children }: Props) {
  const colors = useColors();
  return (
    <View style={styles.row}>
      <Icon name={icon} color={colors.fgMuted} size={20} />
      <Text style={[styles.label, { color: colors.fg }]}>{label}</Text>
      <View style={styles.value}>{children}</View>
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
  label: { fontFamily: fonts.body, fontSize: 16, flex: 1 },
  value: { flexDirection: "row", alignItems: "center", gap: 8 },
});
