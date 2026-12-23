import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

export function SearchField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const colors = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={[
        styles.box,
        { backgroundColor: focused ? colors.selected : colors.surface },
      ]}
    >
      <Icon name="search" color={colors.fgSubtle} size={16} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="Search names, sites, users"
        placeholderTextColor={colors.fgSubtle}
        selectionColor={colors.accent}
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="while-editing"
        returnKeyType="search"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, { color: colors.fg }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    paddingHorizontal: 12,
    borderRadius: radius.control,
  },
  input: { flex: 1, minHeight: 40, fontFamily: fonts.body, fontSize: 16 },
});
