import type { NavRoute, TravelMode } from "@soroi/map-nav";
import type { ParkingLot, Place } from "~/features/api/api";
import { StyleSheet, Switch, Text, View } from "react-native";
import { ModePills } from "~/features/home/components/ModePills";
import { ParkingRow } from "~/features/home/components/ParkingRow";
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
  parking,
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
  parking: {
    on: boolean;
    onToggle: (on: boolean) => void;
    lots: ParkingLot[];
    loading: boolean;
    chosen: ParkingLot | null;
    onChoose: (lot: ParkingLot) => void;
    walk: NavRoute | null;
  };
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
      {mode === "car" ? (
        <View style={styles.list}>
          <View style={styles.switchRow}>
            <Text style={[styles.switchLabel, { color: colors.fg }]}>
              Need parking
            </Text>
            <Switch
              value={parking.on}
              onValueChange={parking.onToggle}
              trackColor={{ true: colors.accent, false: colors.raised }}
            />
          </View>
          {!parking.on ? null : parking.loading ? (
            <Text style={[styles.note, { color: colors.fgMuted }]}>
              Finding parking…
            </Text>
          ) : !parking.lots.length ? (
            <Text style={[styles.note, { color: colors.fgMuted }]}>
              No public parking within 1.2 km.
            </Text>
          ) : (
            parking.lots.slice(0, 3).map((lot) => (
              <ParkingRow
                key={lot.id}
                lot={lot}
                selected={lot.id === parking.chosen?.id}
                walkMinutes={
                  lot.id === parking.chosen?.id && parking.walk
                    ? Math.max(1, Math.round(parking.walk.duration / 60))
                    : Math.max(1, Math.round((lot.distance * 1.3) / 80))
                }
                onPress={() => parking.onChoose(lot)}
              />
            ))
          )}
        </View>
      ) : null}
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
            walk={parking.on ? parking.walk : null}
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
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  switchLabel: { fontFamily: fonts.medium, fontSize: 16 },
  row: { flexDirection: "row", gap: 10 },
});
