import type { TextInputProps } from "react-native";
import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";

type Props = TextInputProps & { label?: string; hint?: string; error?: string };

export function Field({
  label,
  hint,
  error,
  style,
  onFocus,
  onBlur,
  ...props
}: Props) {
  const colors = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      {label ? (
        <Text style={[styles.label, { color: colors.fgMuted }]}>{label}</Text>
      ) : null}
      <TextInput
        placeholderTextColor={colors.fgSubtle}
        selectionColor={colors.accent}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          {
            color: colors.fg,
            backgroundColor: focused ? colors.selected : colors.surface,
          },
          style,
        ]}
      />
      {error || hint ? (
        <Text
          style={[styles.hint, { color: error ? colors.del : colors.fgSubtle }]}
        >
          {error ?? hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  input: {
    minHeight: 44,
    borderRadius: radius.control,
    paddingHorizontal: 12,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  hint: { fontFamily: fonts.body, fontSize: 13 },
});
