import type { PairOffer } from "~/features/devices/pair";
import { useRef, useState } from "react";
import { CameraView, useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PairConfirm } from "~/features/devices/components/PairConfirm";
import { parsePairUrl } from "~/features/devices/pair";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";

/** Adds another device: scan the QR it shows, compare the digits, send the secret key sealed to it. */
export function ScanScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [offer, setOffer] = useState<PairOffer | null>(null);
  const [wrong, setWrong] = useState(false);
  const handled = useRef(false);

  if (offer) {
    return (
      <PairConfirm
        offer={offer}
        onDone={() => router.back()}
        onCancel={() => router.back()}
      />
    );
  }

  if (!permission?.granted) {
    return (
      <View style={[styles.ask, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={[styles.body, { color: colors.fgMuted }]}>
          Secrets needs the camera to read the code on the other device. It uses
          the camera only on this screen.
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
    <View style={[styles.screen, { paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.frame}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={({ data }) => {
            if (handled.current) return;
            const parsed = parsePairUrl(data);
            if (!parsed) return setWrong(true);
            handled.current = true;
            setOffer(parsed);
          }}
        />
      </View>
      <Text
        style={[styles.body, { color: wrong ? colors.del : colors.fgMuted }]}
      >
        {wrong
          ? "That is not a Secrets code. On the new device, sign in and pick Another device."
          : "Point the camera at the code on the new device."}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 24, gap: 16 },
  ask: { flex: 1, padding: 24, gap: 16, justifyContent: "center" },
  frame: { aspectRatio: 1, borderRadius: radius.panel, overflow: "hidden" },
  body: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
  },
});
