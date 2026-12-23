import { useMemo, useState } from "react";
import {
  itemFromCode,
  itemWithCode,
  matchItem,
  missingParts,
  withCode,
} from "@soroi/secrets-crypto";
import { router } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { QrCamera } from "~/features/import/components/QrCamera";
import { addScanned, NOTHING_SCANNED } from "~/features/import/scanned-codes";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { saveItem, useVault } from "~/features/vault/vault-state";

/**
 * Moves 2FA codes from Google Authenticator: scan each export QR code (Transfer accounts, Export).
 * Each code goes onto the matching login in the personal vault, or into a new login.
 */
export function ImportCodesScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const vault = useVault();
  const [list, setList] = useState(NOTHING_SCANNED);
  const [wrong, setWrong] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const personal = vault.vaults.find((entry) => entry.kind === "personal");
  const logins = useMemo(
    () =>
      vault.items
        .filter((item) => item.vaultId === personal?.id && !item.deletedAt)
        .map((item) => ({ id: item.id, data: item.data })),
    [vault.items, personal?.id],
  );
  // Each item takes one code. Later codes for the same item become new logins. A code the
  // vault already holds is not saved again.
  const plan = useMemo(() => {
    const used = new Set<string>();
    return list.codes.map((code) => {
      const held = itemWithCode(code, logins);
      if (held) return { code, held, target: undefined };
      const target = matchItem(
        code,
        logins.filter((login) => !used.has(login.id)),
      );
      if (target) used.add(target);
      return {
        code,
        held: undefined,
        target: logins.find((login) => login.id === target),
      };
    });
  }, [list.codes, logins]);
  const count = plan.filter((entry) => !entry.held).length;
  const missing = missingParts(list.parts);

  function scanned(text: string) {
    const next = addScanned(list, text);
    setWrong(next === null);
    if (next) setList(next);
  }

  async function run() {
    if (!personal) return;
    setSaving(true);
    setError(null);
    try {
      for (const { code, held, target } of plan) {
        if (held) continue;
        await saveItem({
          vaultId: personal.id,
          itemId: target?.id,
          data: target ? withCode(target.data, code.otp) : itemFromCode(code),
        });
      }
      router.back();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView
      contentContainerStyle={[
        styles.screen,
        { paddingBottom: insets.bottom + 24 },
      ]}
    >
      <Text style={[styles.body, { color: colors.fgMuted }]}>
        On the other phone, open Google Authenticator, then Transfer accounts
        and Export accounts. Scan each QR code it shows.
      </Text>
      <QrCamera onCode={scanned} />
      {wrong ? (
        <Text style={[styles.body, { color: colors.del }]}>
          That QR code is not a 2FA code.
        </Text>
      ) : null}
      {missing ? (
        <Text style={[styles.body, { color: colors.fg }]}>
          {missing.read} of {missing.total} QR codes read. Scan the others too,
          their codes are not in the list yet.
        </Text>
      ) : null}
      {plan.length > 0 ? (
        <View style={[styles.list, { backgroundColor: colors.surface }]}>
          {plan.map(({ code, held, target }) => (
            <View key={code.otp} style={styles.row}>
              <Text style={[styles.name, { color: colors.fg }]}>
                {code.issuer || code.account || "No name"}
              </Text>
              <Text style={[styles.meta, { color: colors.fgMuted }]}>
                {[
                  code.account,
                  held
                    ? `already in ${held.data.name}`
                    : target
                      ? `to ${target.data.name}`
                      : "new login",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {list.skipped > 0 ? (
        <Text style={[styles.meta, { color: colors.fgSubtle }]}>
          {list.skipped} counter-based codes were skipped. Secrets makes only
          time-based codes.
        </Text>
      ) : null}
      {error ? (
        <Text style={[styles.body, { color: colors.del }]}>{error}</Text>
      ) : null}
      <Button
        label={
          count > 0
            ? `Import ${count} ${count === 1 ? "code" : "codes"}`
            : "Import"
        }
        kind="primary"
        busy={saving}
        disabled={count === 0 || !personal?.canEdit}
        onPress={() => void run()}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 24, gap: 16 },
  list: { borderRadius: radius.panel, paddingVertical: 4 },
  row: { paddingHorizontal: 16, paddingVertical: 10, gap: 2 },
  name: { fontFamily: fonts.medium, fontSize: 15 },
  meta: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
});
