import { StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AccountButton } from "~/features/pages/components/AccountButton";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { PressScale } from "~/features/ui/components/PressScale";

type Props = { query: string; onQuery: (query: string) => void };

/** The Android top of the page list: title, settings and search. iOS uses the native large title. */
export function PagesHeader({ query, onQuery }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.box, { paddingTop: insets.top + 12 }]}>
      <View style={styles.top}>
        <Text style={[styles.title, { color: colors.fg }]}>Notes</Text>
        <AccountButton />
      </View>
      <View style={[styles.search, { backgroundColor: colors.raised }]}>
        <Icon name="search" color={colors.fgSubtle} size={20} />
        <TextInput
          value={query}
          onChangeText={onQuery}
          placeholder="Search pages"
          placeholderTextColor={colors.fgSubtle}
          selectionColor={colors.accent}
          returnKeyType="search"
          style={[styles.input, { color: colors.fg }]}
        />
        {query ? (
          <PressScale
            hitSlop={10}
            onPress={() => onQuery("")}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
          >
            <Icon name="clear" color={colors.fgSubtle} size={20} />
          </PressScale>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { paddingHorizontal: 20, paddingBottom: 12, gap: 16 },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontFamily: fonts.display, fontSize: 30, lineHeight: 38 },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: radius.control,
  },
  input: { flex: 1, fontFamily: fonts.body, fontSize: 16, padding: 0 },
});
