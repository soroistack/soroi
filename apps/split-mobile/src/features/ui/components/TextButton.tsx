import { Pressable, StyleSheet, Text } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";

/** A small action in the text, next to the thing it changes. */
export function TextButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable accessibilityRole="button" hitSlop={10} onPress={onPress}>
      {({ pressed }) => (
        <Text
          style={[
            styles.label,
            { color: colors.accent, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: fonts.medium, fontSize: 14 },
});
