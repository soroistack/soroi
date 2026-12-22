import { StyleSheet, TextInput, View } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

export function SearchField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const colors = useColors();
  return (
    <View style={[styles.field, { backgroundColor: colors.surface }]}>
      <Icon name="search" color={colors.fgSubtle} size={18} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={label}
        accessibilityLabel={label}
        placeholderTextColor={colors.fgSubtle}
        selectionColor={colors.accent}
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="while-editing"
        style={[styles.input, { color: colors.fg }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 44,
    marginHorizontal: 12,
    marginBottom: 6,
    paddingHorizontal: 12,
    borderRadius: radius.control,
  },
  input: {
    flex: 1,
    height: "100%",
    fontFamily: fonts.body,
    fontSize: 16,
    outlineStyle: "solid",
    outlineWidth: 0,
  },
});
