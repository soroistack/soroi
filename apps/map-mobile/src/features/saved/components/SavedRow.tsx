import type { Place } from "~/features/api/api";
import type { SavedKind } from "~/features/saved/saved-places";
import { Feather } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import { SAVED_LABELS } from "~/features/saved/saved-places";
import { fonts, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

export function SavedRow({
  kind,
  place,
  onPress,
}: {
  kind: SavedKind;
  place: Place | undefined;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <PressScale
      onPress={onPress}
      disabled={!place}
      style={styles.row}
      accessibilityLabel={SAVED_LABELS[kind]}
    >
      <View style={[styles.icon, { backgroundColor: colors.raised }]}>
        <Feather
          name={kind === "home" ? "home" : "briefcase"}
          size={18}
          color={place ? colors.accent : colors.fgMuted}
        />
      </View>
      <View style={styles.texts}>
        <Text style={[styles.name, { color: colors.fg }]}>
          {SAVED_LABELS[kind]}
        </Text>
        <Text
          style={[styles.detail, { color: colors.fgMuted }]}
          numberOfLines={1}
        >
          {place?.name ?? "Open a place and tap Set as " + kind}
        </Text>
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  icon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  texts: { flex: 1 },
  name: { fontFamily: fonts.medium, fontSize: 16 },
  detail: { fontFamily: fonts.body, fontSize: 14, marginTop: 2 },
});
