import type { Freeable } from "~/features/backup/free-up";
import { useEffect, useState } from "react";
import { Image } from "expo-image";
import {
  FlatList,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { findFreeable, freeUp } from "~/features/backup/free-up";
import { sizeLabel } from "~/features/backup/plan";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { ScreenState } from "~/features/ui/components/ScreenState";

const COLUMNS = 4;
const GAP = 2;

const AFTER_DELETE =
  Platform.OS === "ios"
    ? "They stay in Recently Deleted for 30 days. With iCloud Photos on, they also go from iCloud and your other devices."
    : "They are deleted for good on this phone.";

type Step = "look" | "sure" | "checking";

function count(items: number) {
  return items === 1 ? "1 item" : `${items.toLocaleString("en")} items`;
}

export function FreeUpScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [items, setItems] = useState<Freeable[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [step, setStep] = useState<Step>("look");
  const [checked, setChecked] = useState(0);
  const [result, setResult] = useState<string | null>(null);
  const size = (width - GAP * (COLUMNS - 1)) / COLUMNS;

  function load() {
    setError(null);
    findFreeable().then(setItems, setError);
  }

  useEffect(load, []);

  async function run(offered: Freeable[]) {
    setStep("checking");
    setChecked(0);
    try {
      const gone = await freeUp(
        offered.map(({ item }) => item),
        setChecked,
      );
      const ids = new Set(gone.map((item) => item.id));
      const bytes = offered.reduce(
        (sum, entry) => sum + (ids.has(entry.item.id) ? entry.bytes : 0),
        0,
      );
      setResult(
        gone.length
          ? `Deleted ${count(gone.length)}, ${sizeLabel(bytes)}.`
          : "Nothing was deleted.",
      );
      setItems(await findFreeable());
    } catch (failure) {
      setResult(
        `Nothing was deleted. ${failure instanceof Error ? failure.message : ""}`,
      );
    }
    setStep("look");
  }

  if (!items) return <ScreenState error={error} onRetry={load} />;

  const total = sizeLabel(items.reduce((sum, { bytes }) => sum + bytes, 0));
  return (
    <View style={styles.screen}>
      <FlatList
        data={items}
        numColumns={COLUMNS}
        keyExtractor={({ item }) => item.id}
        columnWrapperStyle={styles.tiles}
        ListHeaderComponent={
          <View style={styles.head}>
            {result ? (
              <Text style={[styles.body, { color: colors.accent }]}>
                {result}
              </Text>
            ) : null}
            <Text style={[styles.title, { color: colors.fg }]}>
              {items.length ? `${total} on this phone` : "Nothing to free up"}
            </Text>
            <Text style={[styles.body, { color: colors.fgMuted }]}>
              {items.length
                ? `Soroi Photos has the originals of these ${count(items.length)}. Only the copies on this phone go.`
                : "Photos and videos show here when the server has confirmed that it holds their original files."}
            </Text>
          </View>
        }
        renderItem={({ item: { item } }) => (
          <Image
            accessibilityLabel={item.name}
            source={{ uri: item.thumb }}
            style={{
              width: size,
              height: size,
              backgroundColor: colors.surface,
            }}
            contentFit="cover"
            recyclingKey={item.id}
          />
        )}
      />
      {items.length ? (
        <View
          style={[
            styles.foot,
            {
              backgroundColor: colors.surface,
              paddingBottom: insets.bottom + 16,
            },
          ]}
        >
          {step === "look" ? (
            <Button
              label={`Free up ${total}`}
              kind="primary"
              onPress={() => setStep("sure")}
            />
          ) : (
            <>
              <Text style={[styles.body, { color: colors.fg }]}>
                {step === "sure"
                  ? `Delete ${count(items.length)} from this phone? ${AFTER_DELETE} Your phone asks once more.`
                  : `Checking each file again, ${checked} of ${items.length}`}
              </Text>
              <View style={styles.actions}>
                <Button
                  grow
                  label="Keep them"
                  disabled={step === "checking"}
                  onPress={() => setStep("look")}
                />
                <Button
                  grow
                  kind="danger"
                  label="Delete from phone"
                  busy={step === "checking"}
                  onPress={() => void run(items)}
                />
              </View>
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  head: { padding: 16, gap: 6 },
  title: { fontFamily: fonts.semibold, fontSize: 20 },
  body: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  tiles: { gap: GAP, marginBottom: GAP },
  foot: { padding: 16, gap: 12 },
  actions: { flexDirection: "row", gap: 10 },
});
