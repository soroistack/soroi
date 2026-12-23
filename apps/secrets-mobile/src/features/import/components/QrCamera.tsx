import { useRef } from "react";
import { CameraView, useCameraPermissions } from "expo-camera";
import { StyleSheet, Text, View } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";

/** Reads 2FA QR codes with the camera. Each QR code is passed on once. */
export function QrCamera({ onCode }: { onCode: (text: string) => void }) {
  const colors = useColors();
  const [permission, requestPermission] = useCameraPermissions();
  const seen = useRef(new Set<string>());

  if (!permission?.granted) {
    return (
      <View style={styles.ask}>
        <Text style={[styles.body, { color: colors.fgMuted }]}>
          Secrets reads 2FA QR codes with the camera. The picture stays on this
          phone.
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
    <View style={styles.frame}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={({ data }) => {
          if (seen.current.has(data)) return;
          seen.current.add(data);
          onCode(data);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  ask: { gap: 12, paddingVertical: 8 },
  frame: { aspectRatio: 1, borderRadius: radius.panel, overflow: "hidden" },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
});
