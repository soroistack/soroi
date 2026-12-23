import { router, Stack, useLocalSearchParams } from "expo-router";
import { openBrowserAsync } from "expo-web-browser";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { e2e } from "~/features/api/e2e";
import { useCopy } from "~/features/clipboard/use-copy";
import { FieldRow } from "~/features/items/components/FieldRow";
import { KindIcon } from "~/features/items/components/KindIcon";
import { PendingNotice } from "~/features/items/components/PendingNotice";
import { TotpRow } from "~/features/items/components/TotpRow";
import { isMultiline, KIND_LABELS } from "~/features/items/item";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { SectionLabel } from "~/features/ui/components/SectionLabel";
import { TextHeaderButton } from "~/features/ui/components/TextHeaderButton";
import { setTrashed, useVault } from "~/features/vault/vault-state";

export function ItemScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const vault = useVault();
  const { copied, copy } = useCopy();
  const item = vault.items.find((candidate) => candidate.id === id);
  const itemVault = vault.vaults.find((v) => v.id === item?.vaultId);

  if (!item) {
    return (
      <View style={styles.gone}>
        <Text style={[styles.meta, { color: colors.fgMuted }]}>
          This item is gone.
        </Text>
      </View>
    );
  }

  const { data } = item;
  const canEdit = Boolean(itemVault?.canEdit) && !item.deletedAt;
  const byAgent = item.source.startsWith("agent:");

  function trash() {
    Alert.alert(
      "Move to trash?",
      `${data.name || "This item"} stays in the trash for 30 days.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Move to trash",
          style: "destructive",
          onPress: () => {
            void setTrashed(item!, true);
            router.back();
          },
        },
      ],
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: canEdit
            ? () => (
                <TextHeaderButton
                  label="Edit"
                  strong
                  onPress={() =>
                    router.push({ pathname: "/edit", params: { id: item.id } })
                  }
                />
              )
            : undefined,
        }}
      />
      <ScrollView
        contentContainerStyle={[
          styles.screen,
          { paddingBottom: insets.bottom + 24 },
        ]}
      >
        <View style={styles.head}>
          <KindIcon kind={data.kind} />
          <View style={styles.headText}>
            <Text style={[styles.name, { color: colors.fg }]}>
              {data.name || "Untitled"}
            </Text>
            <Text style={[styles.meta, { color: colors.fgSubtle }]}>
              {KIND_LABELS[data.kind] ?? data.kind} in{" "}
              {itemVault?.name ?? "a vault"}
              {byAgent ? ". Saved by an agent." : ""}
            </Text>
          </View>
        </View>

        <PendingNotice item={item} />

        <View>
          {data.username ? (
            <FieldRow
              label="Username"
              value={data.username}
              copied={copied === "username"}
              onCopy={() => void copy("username", data.username)}
            />
          ) : null}
          {data.fields.map((field) =>
            field.type === "totp" ? (
              <TotpRow
                key={field.id}
                label={field.label}
                value={field.value}
                copied={copied === field.id}
                onCopy={(code) => {
                  void copy(field.id, code);
                  e2e.reportOpened(item.id, "copy");
                }}
              />
            ) : (
              <FieldRow
                key={field.id}
                label={field.label}
                value={field.value}
                secret={field.type === "secret"}
                multiline={isMultiline(data.kind, field)}
                copied={copied === field.id}
                onCopy={() => {
                  void copy(field.id, field.value);
                  if (field.type === "secret")
                    e2e.reportOpened(item.id, "copy");
                }}
                onReveal={() => e2e.reportOpened(item.id, "reveal")}
                onOpen={
                  field.type === "url"
                    ? () => void openBrowserAsync(field.value)
                    : undefined
                }
              />
            ),
          )}
        </View>

        {data.urls.length > 0 ? (
          <View>
            {data.urls.map((url, index) => (
              <FieldRow
                key={`${url}-${index}`}
                label={data.urls.length === 1 ? "Site" : `Site ${index + 1}`}
                value={url}
                copied={copied === `url-${index}`}
                onCopy={() => void copy(`url-${index}`, url)}
                onOpen={() =>
                  void openBrowserAsync(
                    url.includes("://") ? url : `https://${url}`,
                  )
                }
              />
            ))}
          </View>
        ) : null}

        {data.notes ? (
          <View>
            <SectionLabel label="Notes" />
            <Text selectable style={[styles.notes, { color: colors.fg }]}>
              {data.notes}
            </Text>
          </View>
        ) : null}

        {data.tags.length > 0 ? (
          <Text style={[styles.meta, { color: colors.fgSubtle }]}>
            Tags: {data.tags.join(", ")}
          </Text>
        ) : null}

        <View style={styles.actions}>
          <Button
            label="History"
            grow
            onPress={() =>
              router.push({
                pathname: "/history/[id]",
                params: { id: item.id },
              })
            }
          />
          {canEdit ? (
            <Button label="Move to trash" kind="danger" grow onPress={trash} />
          ) : null}
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 16, gap: 16 },
  gone: { flex: 1, alignItems: "center", justifyContent: "center" },
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 4 },
  headText: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.semibold, fontSize: 22 },
  meta: { fontFamily: fonts.body, fontSize: 13 },
  notes: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  actions: { flexDirection: "row", gap: 8, paddingTop: 8 },
});
