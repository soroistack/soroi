import type { Place } from "~/features/api/api";
import { StyleSheet, Text, View } from "react-native";
import { Sheet } from "~/features/home/components/Sheet";
import { SaveToggles } from "~/features/saved/components/SaveToggles";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";

export function PlaceSheet({
  place,
  onDirections,
  onClose,
}: {
  place: Place;
  onDirections: () => void;
  onClose: () => void;
}) {
  const colors = useColors();
  const detail =
    place.postal ??
    [place.kind === "address" ? "" : place.address, place.area]
      .filter(Boolean)
      .join(", ");
  return (
    <Sheet>
      <View>
        <Text style={[styles.name, { color: colors.fg }]} numberOfLines={2}>
          {place.name}
        </Text>
        {detail ? (
          <Text selectable style={[styles.detail, { color: colors.fgMuted }]}>
            {detail}
          </Text>
        ) : null}
      </View>
      <SaveToggles place={place} />
      <View style={styles.row}>
        <Button label="Directions" icon="navigation" onPress={onDirections} />
        <Button label="Close" variant="secondary" onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  name: { fontFamily: fonts.semibold, fontSize: 22 },
  detail: { fontFamily: fonts.body, fontSize: 15, marginTop: 4 },
  row: { flexDirection: "row", gap: 10 },
});
