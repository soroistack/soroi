import type { IconName } from "~/features/ui/components/Icon";
import { selectionAsync } from "expo-haptics";
import { Pressable, StyleSheet } from "react-native";
import { radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

type Props = {
  icon: IconName;
  label: string;
  active?: boolean;
  onPress: () => void;
};

// Format buttons are pressed many times a minute, so they change state without animation.
export function FormatButton({ icon, label, active = false, onPress }: Props) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      hitSlop={4}
      onPress={() => {
        void selectionAsync();
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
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
  button: {
    width: 40,
    height: 40,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
});
