import type { Place } from "~/features/api/api";
import { Feather } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import {
  SAVED_LABELS,
  forgetPlace,
  savePlace,
  useSavedPlaces,
} from "~/features/saved/saved-places";
import { fonts, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

/** "Set as home" and "Set as work" for the place sheet. Tap again to forget. */
export function SaveToggles({ place }: { place: Place }) {
  const colors = useColors();
  const saved = useSavedPlaces();
  return (
    <View style={styles.row}>
      {(["home", "work"] as const).map((kind) => {
        const isThis = saved[kind]?.id === place.id;
        return (
          <PressScale
            key={kind}
            onPress={() =>
              isThis ? forgetPlace(kind) : savePlace(kind, place)
            }
            accessibilityState={{ selected: isThis }}
            style={[
              styles.toggle,
              {
                backgroundColor: isThis ? colors.accentSoft : colors.raised,
              },
            ]}
          >
            <Feather
              name={kind === "home" ? "home" : "briefcase"}
              size={16}
              color={isThis ? colors.accent : colors.fgMuted}
            />
            <Text style={[styles.label, { color: colors.fg }]}>
              {isThis
                ? `Saved as ${SAVED_LABELS[kind].toLowerCase()}`
                : `Set as ${SAVED_LABELS[kind].toLowerCase()}`}
            </Text>
          </PressScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 10 },
  toggle: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  label: { fontFamily: fonts.medium, fontSize: 14 },
});
