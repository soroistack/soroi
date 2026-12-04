import type { TextInputProps } from "react-native";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";

type Props = TextInputProps & { label?: string; hint?: string };

export function Field({ label, hint, style, ...props }: Props) {
  const colors = useColors();
  return (
    <View style={styles.field}>
      {label ? (
        <Text style={[styles.label, { color: colors.fgMuted }]}>{label}</Text>
      ) : null}
      <TextInput
        placeholderTextColor={colors.fgSubtle}
        selectionColor={colors.accent}
        {...props}
        style={[
          styles.input,
          {
            color: colors.fg,
            backgroundColor: colors.raised,
            borderColor: colors.line,
          },
          style,
        ]}
      />
      {hint ? (
        <Text style={[styles.hint, { color: colors.fgSubtle }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontFamily: fonts.medium, fontSize: 14 },
  input: {
    minHeight: 48,
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    fontFamily: fonts.body,
    fontSize: 17,
  },
  hint: { fontFamily: fonts.body, fontSize: 13 },
});
