import type { IconName } from "~/features/ui/components/Icon";
import { Pressable, StyleSheet } from "react-native";
import { viewer } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

export function ViewerButton({
  icon,
  label,
  color = viewer.fg,
  onPress,
}: {
  icon: IconName;
  label: string;
  color?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && { opacity: 0.5 }]}
    >
      <Icon name={icon} color={color} size={22} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
