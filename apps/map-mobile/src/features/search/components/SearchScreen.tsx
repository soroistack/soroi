import type { Place } from "~/features/api/api";
import { useEffect, useState } from "react";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { FlatList, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { searchPlaces } from "~/features/api/api";
import { lastPosition } from "~/features/home/last-position";
import { pickPlace } from "~/features/home/picked-place";
import { SavedRow } from "~/features/saved/components/SavedRow";
import { useSavedPlaces } from "~/features/saved/saved-places";
import { ResultRow } from "~/features/search/components/ResultRow";
import { fonts, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

export function SearchScreen() {
  const router = useRouter();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [error, setError] = useState<string | null>(null);
  const saved = useSavedPlaces();
  const pick = (place: Place) => {
    pickPlace(place);
    router.back();
  };

  // Searches 200 ms after the last key, so typing does not send a request per letter.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setPlaces([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      searchPlaces(q, lastPosition() ?? undefined)
        .then((found) => {
          if (cancelled) return;
          setPlaces(found);
          setError(null);
        })
        .catch(
          () => !cancelled && setError("No connection to the map server."),
        );
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: colors.canvas, paddingTop: insets.top + 8 },
      ]}
    >
      <View
        style={[
          styles.field,
          { backgroundColor: colors.surface, borderColor: colors.line },
        ]}
      >
        <PressScale
          onPress={() => router.back()}
          hitSlop={10}
          accessibilityLabel="Back"
        >
          <Feather name="arrow-left" size={22} color={colors.fgMuted} />
        </PressScale>
        <TextInput
          value={query}
          onChangeText={setQuery}
          autoFocus
          placeholder="Search places and addresses"
          placeholderTextColor={colors.fgSubtle}
          returnKeyType="search"
          autoCorrect={false}
          style={[styles.input, { color: colors.fg }]}
          onSubmitEditing={() => {
            if (!places[0]) return;
            pickPlace(places[0]);
            router.back();
          }}
        />
      </View>
      {error ? (
        <Text style={[styles.error, { color: colors.danger }]}>{error}</Text>
      ) : null}
      {query.trim().length < 2 ? (
        <View>
          {(["home", "work"] as const).map((kind) => (
            <SavedRow
              key={kind}
              kind={kind}
              place={saved[kind]}
              onPress={() => saved[kind] && pick(saved[kind])}
            />
          ))}
        </View>
      ) : null}
      <FlatList
        data={places}
        keyExtractor={(place) => place.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
        renderItem={({ item }) => (
          <ResultRow
            place={item}
            onPress={() => pick(item)}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 12, gap: 8 },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    height: 54,
    borderRadius: 27,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 18,
  },
  input: { flex: 1, fontFamily: fonts.body, fontSize: 17 },
  error: { fontFamily: fonts.body, fontSize: 15, paddingHorizontal: 8 },
});
