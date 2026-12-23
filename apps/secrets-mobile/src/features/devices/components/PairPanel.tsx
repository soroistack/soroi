import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { PairQr } from "~/features/devices/components/PairQr";
import { usePairing } from "~/features/devices/use-pairing";
import { fonts, useColors } from "~/features/theme/theme";

/** The QR and the six digits a trusted device checks, while the phone waits for the sealed secret key. */
export function PairPanel() {
  const colors = useColors();
  const { offer, error } = usePairing();
  if (!offer) return <ActivityIndicator color={colors.accent} />;
  return (
    <View style={styles.pair}>
      <PairQr value={offer.url} />
      <Text style={[styles.code, { color: colors.fg }]}>
        {offer.code.slice(0, 3)} {offer.code.slice(3)}
      </Text>
      <Text style={[styles.body, styles.center, { color: colors.fgMuted }]}>
        On a phone where Secrets is open, go to Settings, Add a device, and scan
        this code. Check that both show the same six digits.
      </Text>
      <Text
        style={[styles.note, { color: error ? colors.del : colors.fgSubtle }]}
      >
        {error ?? "Waiting for the other device…"}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  center: { textAlign: "center" },
  pair: { alignItems: "center", gap: 14 },
  code: { fontFamily: fonts.monoMedium, fontSize: 28, letterSpacing: 4 },
  note: { fontFamily: fonts.body, fontSize: 13, textAlign: "center" },
});
