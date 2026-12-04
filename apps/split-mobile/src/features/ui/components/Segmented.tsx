import { selectionAsync } from "expo-haptics";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
}) {
  const colors = useColors();
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.track, { backgroundColor: colors.raised }]}
    >
      {options.map(([key, label]) => {
        const on = key === value;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (on) return;
              void selectionAsync();
              onChange(key);
            }}
            style={[
              styles.option,
              on && {
                backgroundColor: colors.surface,
                borderColor: colors.line,
              },
            ]}
          >
            <Text
              style={[
                styles.label,
                { color: on ? colors.fg : colors.fgMuted },
                on && { fontFamily: fonts.semibold },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: "row", borderRadius: radius.control, padding: 3 },
  option: {
    flex: 1,
    height: 36,
    borderRadius: radius.control - 3,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  label: { fontFamily: fonts.medium, fontSize: 14 },
});
