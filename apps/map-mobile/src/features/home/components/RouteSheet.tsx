import type { NavRoute, TravelMode } from "@soroi/map-nav";
import type { Place } from "~/features/api/api";
import { StyleSheet, Text, View } from "react-native";
import { ModePills } from "~/features/home/components/ModePills";
import { RouteCard } from "~/features/home/components/RouteCard";
import { Sheet } from "~/features/home/components/Sheet";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";

export function RouteSheet({
  destination,
  mode,
  onMode,
  routes,
  selected,
  onSelect,
  loading,
  error,
  onStart,
  onClose,
}: {
  destination: Place;
  mode: TravelMode;
  onMode: (mode: TravelMode) => void;
  routes: NavRoute[];
  selected: number;
  onSelect: (index: number) => void;
  loading: boolean;
  error: string | null;
  onStart: () => void;
  onClose: () => void;
}) {
  const colors = useColors();
  return (
    <Sheet>
      <Text style={[styles.title, { color: colors.fg }]} numberOfLines={1}>
        {destination.name}
      </Text>
      <ModePills value={mode} onChange={onMode} />
      {loading ? (
        <Text style={[styles.note, { color: colors.fgMuted }]}>
          Finding routes…
        </Text>
      ) : null}
      {error ? (
        <Text style={[styles.note, { color: colors.danger }]}>{error}</Text>
      ) : null}
      <View style={styles.list}>
        {routes.map((route, index) => (
          <RouteCard
            key={index}
            route={route}
            selected={index === selected}
            onPress={() => onSelect(index)}
          />
        ))}
      </View>
      <View style={styles.row}>
        <Button
          label="Start"
          icon="navigation"
          onPress={onStart}
          disabled={!routes.length}
        />
        <Button label="Close" variant="secondary" onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.semibold, fontSize: 20 },
  note: { fontFamily: fonts.body, fontSize: 15 },
  list: { gap: 8 },
  row: { flexDirection: "row", gap: 10 },
});
