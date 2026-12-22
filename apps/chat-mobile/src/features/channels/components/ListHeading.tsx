import type { IconName } from "~/features/ui/components/Icon";
import { StyleSheet, Text, View } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";
import { HeaderButton } from "~/features/ui/components/HeaderButton";

export function ListHeading({
  label,
  icon,
  action,
  onPress,
}: {
  label: string;
  icon: IconName;
  action: string;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <View style={styles.row}>
      <Text
        accessibilityRole="header"
        style={[styles.label, { color: colors.fgMuted }]}
      >
        {label}
      </Text>
      <HeaderButton icon={icon} label={action} onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 10,
    paddingLeft: 12,
    paddingRight: 4,
  },
  label: { fontFamily: fonts.medium, fontSize: 13 },
});
