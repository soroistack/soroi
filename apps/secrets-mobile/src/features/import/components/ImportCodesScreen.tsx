import type { ImportedCode } from "@soroi/secrets-crypto";
import { useMemo, useRef, useState } from "react";
import { itemFromCode, matchItem, withCode } from "@soroi/secrets-crypto";
import { CameraView, useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { addScanned } from "~/features/import/scanned-codes";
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
  const [permission, requestPermission] = useCameraPermissions();
  const [list, setList] = useState<{ codes: ImportedCode[]; skipped: number }>({
    codes: [],
    skipped: 0,
  });
  const [wrong, setWrong] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seen = useRef(new Set<string>());

  const personal = vault.vaults.find((entry) => entry.kind === "personal");
  const logins = useMemo(
    () =>
      vault.items
        .filter((item) => item.vaultId === personal?.id && !item.deletedAt)
        .map((item) => ({ id: item.id, data: item.data })),
    [vault.items, personal?.id],
  );
  // Each item takes one code. Later codes for the same item become new logins.
  const plan = useMemo(() => {
    const used = new Set<string>();
    return list.codes.map((code) => {
      const target = matchItem(
        code,
        logins.filter((login) => !used.has(login.id)),
      );
      if (target) used.add(target);
      return { code, target: logins.find((login) => login.id === target) };
    });
  }, [list.codes, logins]);

  async function run() {
    if (!personal) return;
    setSaving(true);
    setError(null);
    try {
      for (const { code, target } of plan) {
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

  if (!permission?.granted) {
    return (
      <View style={[styles.ask, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={[styles.body, { color: colors.fgMuted }]}>
          Secrets reads the export QR codes of Google Authenticator with the
          camera. It uses the camera only on this screen.
        </Text>
        <Button
          label="Allow the camera"
          kind="primary"
          onPress={() => void requestPermission()}
        />
      </View>
    );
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
      <View style={styles.frame}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={({ data }) => {
            if (seen.current.has(data)) return;
            seen.current.add(data);
            let next: ReturnType<typeof addScanned>;
            try {
              next = addScanned(list, data);
            } catch {
              next = null;
            }
            setWrong(next === null);
            if (next) setList(next);
          }}
        />
      </View>
      {wrong ? (
        <Text style={[styles.body, { color: colors.del }]}>
          That QR code is not a 2FA code.
        </Text>
      ) : null}
      {plan.length > 0 ? (
        <View style={[styles.list, { backgroundColor: colors.surface }]}>
          {plan.map(({ code, target }) => (
            <View key={code.otp} style={styles.row}>
              <Text style={[styles.name, { color: colors.fg }]}>
                {code.issuer || code.account || "No name"}
              </Text>
              <Text style={[styles.meta, { color: colors.fgMuted }]}>
                {[code.account, target ? `to ${target.data.name}` : "new login"]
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
          plan.length > 0
            ? `Import ${plan.length} ${plan.length === 1 ? "code" : "codes"}`
            : "Import"
        }
        kind="primary"
        busy={saving}
        disabled={plan.length === 0 || !personal?.canEdit}
        onPress={() => void run()}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 24, gap: 16 },
  ask: { flex: 1, padding: 24, gap: 16, justifyContent: "center" },
  frame: { aspectRatio: 1, borderRadius: radius.panel, overflow: "hidden" },
  list: { borderRadius: radius.panel, paddingVertical: 4 },
  row: { paddingHorizontal: 16, paddingVertical: 10, gap: 2 },
  name: { fontFamily: fonts.medium, fontSize: 15 },
  meta: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
});
