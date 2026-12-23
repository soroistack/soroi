import { useEffect, useRef, useState } from "react";
import { router } from "expo-router";
import { FlatList, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { copyCode } from "~/features/clipboard/copy";
import { searchCodes } from "~/features/codes/codes";
import { removeCode, useCodes } from "~/features/codes/codes-state";
import { CodeRow } from "~/features/codes/components/CodeRow";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Icon } from "~/features/ui/components/Icon";
import { PressScale } from "~/features/ui/components/PressScale";

export function CodesScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const state = useCodes();
  const [query, setQuery] = useState("");
  const [now, setNow] = useState(Date.now());
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const shown = searchCodes(state.codes, query);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 12 }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.fg }]}>Authenticator</Text>
        <PressScale
          accessibilityRole="button"
          accessibilityLabel="Add a code"
          onPress={() => router.push("/add")}
          style={[styles.add, { backgroundColor: colors.accent }]}
        >
          <Icon name="add" color={colors.accentInk} size={20} />
        </PressScale>
      </View>
      {state.codes.length > 0 ? (
        <View style={[styles.search, { backgroundColor: colors.surface }]}>
          <Icon name="search" color={colors.fgSubtle} size={16} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search"
            placeholderTextColor={colors.fgSubtle}
            autoCorrect={false}
            autoCapitalize="none"
            style={[styles.searchInput, { color: colors.fg }]}
          />
        </View>
      ) : null}
      {state.status === "error" ? (
        <Text style={[styles.body, { color: colors.del }]}>{state.error}</Text>
      ) : null}
      <FlatList
        data={shown}
        keyExtractor={(code) => code.id}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        style={[
          styles.list,
          shown.length > 0 && { backgroundColor: colors.surface },
        ]}
        renderItem={({ item }) => (
          <CodeRow
            code={item}
            now={now}
            copied={copied === item.id}
            onCopy={(value) => {
              void copyCode(value);
              setCopied(item.id);
              clearTimeout(timer.current);
              timer.current = setTimeout(() => setCopied(null), 1500);
            }}
            onDelete={() => void removeCode(item.id)}
          />
        )}
        ListEmptyComponent={
          state.status === "ready" ? (
            <View style={styles.empty}>
              <Text style={[styles.body, { color: colors.fgMuted }]}>
                {query
                  ? "Nothing matches."
                  : "No codes yet. Scan the QR code a site shows when you turn on 2FA, or move your codes from Google Authenticator."}
              </Text>
              {query ? null : (
                <Button
                  label="Add a code"
                  kind="primary"
                  onPress={() => router.push("/add")}
                />
              )}
            </View>
          ) : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 16, gap: 12 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontFamily: fonts.semibold, fontSize: 24 },
  add: {
    width: 40,
    height: 40,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: radius.control,
  },
  searchInput: { flex: 1, fontFamily: fonts.body, fontSize: 15 },
  list: { borderRadius: radius.panel, flexGrow: 0 },
  empty: { padding: 16, gap: 16 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
});
