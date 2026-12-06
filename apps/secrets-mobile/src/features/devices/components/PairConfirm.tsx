import type { PairOffer } from "~/features/devices/pair";
import { useState } from "react";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { StyleSheet, Text, View } from "react-native";
import { sendSecretKey } from "~/features/devices/send-key";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";

/** The six digits from the scanned code. The person checks the new device shows the same before the key goes. */
export function PairConfirm({
  offer,
  onDone,
  onCancel,
}: {
  offer: PairOffer;
  onDone: () => void;
  onCancel: () => void;
}) {
  const colors = useColors();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await sendSecretKey(offer);
      void notificationAsync(NotificationFeedbackType.Success);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send the key.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.box}>
      <Text style={[styles.body, { color: colors.fgMuted }]}>
        Does the other device show this code?
      </Text>
      <Text style={[styles.code, { color: colors.fg }]}>
        {offer.code.slice(0, 3)} {offer.code.slice(3)}
      </Text>
      <Text
        style={[styles.body, { color: error ? colors.del : colors.fgSubtle }]}
      >
        {error ??
          "Only send when the digits match. The new device then asks for your master password once."}
      </Text>
      <Button
        label="The codes match, add it"
        kind="primary"
        busy={busy}
        onPress={() => void send()}
      />
      <Button label="They differ, stop" onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 14, padding: 24 },
  body: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
  },
  code: {
    fontFamily: fonts.monoMedium,
    fontSize: 36,
    letterSpacing: 6,
    textAlign: "center",
  },
});
