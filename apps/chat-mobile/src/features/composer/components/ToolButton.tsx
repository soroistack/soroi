import type { IconName } from "~/features/ui/components/Icon";
import { Pressable, StyleSheet } from "react-native";
import { radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

export function ToolButton({
  icon,
  label,
  active = false,
  onPress,
}: {
  icon: IconName;
  label: string;
  active?: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      hitSlop={{ top: 4, bottom: 4 }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        (active || pressed) && { backgroundColor: colors.raised },
      ]}
    >
      <Icon name={icon} color={active ? colors.fg : colors.fgMuted} size={21} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 36,
    height: 36,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
});
