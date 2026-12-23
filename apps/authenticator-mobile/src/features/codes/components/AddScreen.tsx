import { useRef, useState } from "react";
import { CameraView, useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { addImported } from "~/features/codes/codes-state";
import { codesFrom } from "~/features/codes/scan";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { SectionLabel } from "~/features/ui/components/SectionLabel";

/**
 * Scans a site's 2FA QR code, or the export QR codes of Google Authenticator (several in a row),
 * or takes a pasted setup key.
 */
export function AddScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(
    null,
  );
  const [key, setKey] = useState("");
  const [issuer, setIssuer] = useState("");
  const [account, setAccount] = useState("");
  const total = useRef(0);
  const seen = useRef(new Set<string>());

  async function take(
    text: string,
    names?: { issuer: string; account: string },
  ) {
    const found = codesFrom(text, names);
    if (!found) {
      setNote({ text: "That is not a 2FA code.", bad: true });
      return false;
    }
    const added = await addImported(found.codes);
    total.current += added;
    const export_ = /^otpauth-migration:/i.test(text.trim());
    if (!export_) {
      router.back();
      return true;
    }
    setNote({
      text: `${total.current} codes added${found.skipped ? `, ${found.skipped} counter-based skipped` : ""}. Scan the next QR code, or go back.`,
    });
    return true;
  }

  const input = [
    styles.input,
    { backgroundColor: colors.raised, color: colors.fg },
  ];

  return (
    <ScrollView
      contentContainerStyle={[
        styles.screen,
        { paddingBottom: insets.bottom + 24 },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      {permission?.granted ? (
        <View style={styles.frame}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={({ data }) => {
              if (seen.current.has(data)) return;
              seen.current.add(data);
              void take(data);
            }}
          />
        </View>
      ) : (
        <Button
          label="Scan a QR code"
          kind="primary"
          onPress={() => void requestPermission()}
        />
      )}
      <Text
        style={[
          styles.body,
          { color: note?.bad ? colors.del : colors.fgMuted },
        ]}
      >
        {note?.text ??
          "Scan the QR code the site shows. From Google Authenticator: Transfer accounts, Export accounts, then scan each QR code."}
      </Text>

      <SectionLabel label="Or enter the setup key" />
      <TextInput
        value={key}
        onChangeText={setKey}
        placeholder="Setup key or otpauth:// link"
        placeholderTextColor={colors.fgSubtle}
        autoCapitalize="characters"
        autoCorrect={false}
        style={[input, styles.mono]}
      />
      <TextInput
        value={issuer}
        onChangeText={setIssuer}
        placeholder="Site, like GitHub"
        placeholderTextColor={colors.fgSubtle}
        style={input}
      />
      <TextInput
        value={account}
        onChangeText={setAccount}
        placeholder="Account, like your e-mail"
        placeholderTextColor={colors.fgSubtle}
        autoCapitalize="none"
        style={input}
      />
      <Button
        label="Add"
        disabled={!key.trim()}
        onPress={() => void take(key, { issuer, account })}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 24, gap: 12 },
  frame: { aspectRatio: 1, borderRadius: radius.panel, overflow: "hidden" },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  input: {
    height: 44,
    borderRadius: radius.control,
    paddingHorizontal: 12,
    fontFamily: fonts.body,
    fontSize: 15,
  },
  mono: { fontFamily: fonts.mono },
});
