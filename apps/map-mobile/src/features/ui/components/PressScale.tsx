import type { PressableProps, StyleProp, ViewStyle } from "react-native";
import { Pressable } from "react-native";

// A button that shrinks a little while pressed.
export function PressScale({
  style,
  ...props
}: Omit<PressableProps, "style"> & { style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      {...props}
      accessibilityRole="button"
      style={({ pressed }) => [
        style,
        pressed && { transform: [{ scale: 0.97 }], opacity: 0.9 },
      ]}
    />
  );
}
