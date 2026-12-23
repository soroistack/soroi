import { selectionAsync } from "expo-haptics";
import { StyleSheet, Text, View } from "react-native";
import { REMIND_CHOICES } from "~/features/plan/plan";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

type Props = {
  value: number | null;
  onChange: (minutes: number | null) => void;
};

export function RemindChoices({ value, onChange }: Props) {
  const colors = useColors();
  return (
    <View style={styles.wrap}>
      {REMIND_CHOICES.map((choice) => {
        const on = choice.minutes === value;
        return (
          <PressScale
            key={choice.label}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => {
              void selectionAsync();
              onChange(choice.minutes);
            }}
            style={[
              styles.chip,
              { backgroundColor: on ? colors.accentSoft : colors.raised },
            ]}
          >
            <Text
              style={[
                styles.text,
                { color: on ? colors.accent : colors.fgMuted },
              ]}
            >
              {choice.label}
            </Text>
          </PressScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.control,
  },
  text: { fontFamily: fonts.medium, fontSize: 14 },
});
