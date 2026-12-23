import type { IconName } from "~/features/ui/components/Icon";
import { Pressable, StyleSheet, View } from "react-native";
import { useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

export function HeaderButton({
  icon,
  label,
  badge = false,
  onPress,
}: {
  icon: IconName;
  label: string;
  // A dot for something new behind the button.
  badge?: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && { opacity: 0.5 }]}
    >
      <Icon name={icon} color={colors.fgMuted} size={20} />
      {badge ? (
        <View style={[styles.badge, { backgroundColor: colors.del }]} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
