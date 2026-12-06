import type { ViewVault } from "~/features/vault/view";
import { selectionAsync } from "expo-haptics";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";

/** All vaults, or one. The picked one gets the brighter fill, as in Soroi Desktop. */
export function VaultChips({
  vaults,
  value,
  onChange,
}: {
  vaults: ViewVault[];
  value: string | null;
  onChange: (vaultId: string | null) => void;
}) {
  const colors = useColors();
  const options: [string | null, string][] = [
    [null, "All"],
    ...vaults.map((v) => [v.id, v.name] as [string, string]),
  ];
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {options.map(([id, name]) => {
        const on = id === value;
        return (
          <Pressable
            key={id ?? "all"}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (on) return;
              void selectionAsync();
              onChange(id);
            }}
            style={[
              styles.chip,
              { backgroundColor: on ? colors.selected : colors.surface },
            ]}
          >
            <Text
              style={[styles.label, { color: on ? colors.fg : colors.fgMuted }]}
            >
              {name}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 6, paddingHorizontal: 16 },
  chip: {
    paddingHorizontal: 12,
    height: 32,
    borderRadius: radius.chip,
    justifyContent: "center",
  },
  label: { fontFamily: fonts.medium, fontSize: 14 },
});
