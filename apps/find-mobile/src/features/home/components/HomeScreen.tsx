import type { FromEmbed } from "@soroi/map-nav";
import type { Person } from "~/features/api/types";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { router } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePeople, useShares } from "~/features/api/queries";
import { PersonRow } from "~/features/home/components/PersonRow";
import { MapView } from "~/features/map/components/MapView";
import { useMapBridge } from "~/features/map/use-map-bridge";
import { initials, personColor, STALE_MS } from "~/features/people/format";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { useSharingOn } from "~/features/tracking/state";
import { HeaderButton } from "~/features/ui/components/HeaderButton";
import { PressScale } from "~/features/ui/components/PressScale";

const located = (person: Person) => person.position !== null;

/** The map with everyone who shares with you, and a list of them below. */
export function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const people = usePeople();
  const shares = useShares();
  const [selected, setSelected] = useState<string | null>(null);
  const [panel, setPanel] = useState(240);
  const fitted = useRef(false);

  const onEvent = useCallback((event: FromEmbed) => {
    if (event.type === "person") setSelected(event.id);
    if (event.type === "tap") setSelected(null);
  }, []);
  const { webRef, send, onMessage } = useMapBridge(onEvent);

  const list = useMemo(() => people.data ?? [], [people.data]);

  useEffect(() => {
    const now = Date.now();
    send({
      type: "people",
      people: list.filter(located).map((person) => ({
        id: person.id,
        initials: initials(person.name),
        color: personColor(person.id),
        position: person.position!,
        accuracy: person.accuracy,
        stale: now - (person.fixedAt ?? 0) > STALE_MS,
      })),
    });
    // The first answer frames everyone. Later polls leave the camera where the person put it.
    const points = list.filter(located).map((p) => p.position!);
    if (!fitted.current && points.length) {
      fitted.current = true;
      send({ type: "fitPoints", points, bottom: panel + 24 });
    }
  }, [list, send, panel]);

  function focus(person: Person) {
    setSelected(person.id);
    if (person.position)
      send({
        type: "fitPoints",
        points: [person.position],
        bottom: panel + 24,
      });
  }

  const sharingWith = shares.data?.sharingWith.length ?? 0;
  const sharing = useSharingOn();
  const mine = (sharing || shares.data?.live) && !shares.data?.paused;
  const status = !mine
    ? "Your location is off"
    : sharingWith === 0
      ? "Your location is on. Invite someone to see it."
      : `Your location is shared with ${sharingWith} ${sharingWith === 1 ? "person" : "people"}`;

  return (
    <View style={styles.screen}>
      <MapView webRef={webRef} onMessage={onMessage} />
      <View
        onLayout={(event) => setPanel(event.nativeEvent.layout.height)}
        style={[
          styles.panel,
          { backgroundColor: colors.canvas, paddingBottom: insets.bottom + 8 },
        ]}
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.fg }]}>People</Text>
          <HeaderButton
            icon="people"
            label="Sharing"
            onPress={() => router.push("/people")}
          />
          <HeaderButton
            icon="settings"
            label="Settings"
            onPress={() => router.push("/settings")}
          />
        </View>
        <PressScale
          onPress={() => router.push("/people")}
          style={[styles.status, { backgroundColor: colors.surface }]}
        >
          <View
            style={[
              styles.dot,
              { backgroundColor: mine ? colors.accent : colors.fgSubtle },
            ]}
          />
          <Text
            style={[styles.statusText, { color: colors.fgMuted }]}
            numberOfLines={1}
          >
            {status}
          </Text>
        </PressScale>
        <ScrollView style={styles.list} contentContainerStyle={styles.rows}>
          {list.length === 0 && !people.isLoading ? (
            <Text style={[styles.empty, { color: colors.fgMuted }]}>
              {people.error
                ? people.error.message
                : "Nobody shares with you yet. Send someone an invite from Sharing, and ask them to send you one."}
            </Text>
          ) : null}
          {list.map((person) => (
            <PersonRow
              key={person.id}
              person={person}
              selected={person.id === selected}
              onPress={() => focus(person)}
            />
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  panel: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: "48%",
    borderTopLeftRadius: radius.panel + 4,
    borderTopRightRadius: radius.panel + 4,
    paddingTop: 12,
    paddingHorizontal: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 4,
    paddingBottom: 8,
  },
  title: { flex: 1, fontFamily: fonts.semibold, fontSize: 18 },
  status: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.control,
    marginBottom: 6,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { flex: 1, fontFamily: fonts.body, fontSize: 13 },
  list: { flexGrow: 0 },
  rows: { gap: 2, paddingBottom: 4 },
  empty: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    padding: 12,
  },
});
