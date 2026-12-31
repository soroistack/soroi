import type { IconName } from "~/features/ui/components/Icon";
import { selectionAsync } from "expo-haptics";
import { Pressable, StyleSheet } from "react-native";
import { radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

type Props = {
  icon: IconName;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onPress: () => void;
};

// Format buttons are pressed many times a minute, so they change state without animation.
export function FormatButton({
  icon,
  label,
  active = false,
  disabled = false,
  onPress,
}: Props) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={() => {
        void selectionAsync();
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        disabled && styles.disabled,
        {
          backgroundColor: active
            ? colors.accentSoft
            : pressed
              ? colors.raised
              : "transparent",
        },
      ]}
    >
      <Icon
        name={icon}
        color={active ? colors.accent : colors.fgMuted}
        size={20}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  disabled: { opacity: 0.35 },
  button: {
    width: 40,
    height: 40,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
});
