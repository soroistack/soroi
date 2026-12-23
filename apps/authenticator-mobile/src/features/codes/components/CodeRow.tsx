import type { Code } from "~/features/codes/codes";
import { currentOtp } from "@soroi/secrets-crypto";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

/** One code: tap to copy, hold to delete. A bar under the code shows the seconds left. */
export function CodeRow({
  code,
  now,
  copied,
  onCopy,
  onDelete,
}: {
  code: Code;
  now: number;
  copied: boolean;
  onCopy: (value: string) => void;
  onDelete: () => void;
}) {
  const colors = useColors();
  const otp = currentOtp(code.otp, now);
  const ending = otp ? otp.left <= 5 : false;
  const half = otp ? Math.ceil(otp.code.length / 2) : 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Copy the ${code.issuer || code.account} code`}
      onPress={() => otp && onCopy(otp.code)}
      onLongPress={() =>
        Alert.alert(
          `Delete ${code.issuer || code.account}?`,
          "Turn off 2FA on the site first, or you lose access to the account.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Delete", style: "destructive", onPress: onDelete },
          ],
        )
      }
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.raised },
      ]}
    >
      <View style={styles.text}>
        <Text
          style={[styles.issuer, { color: colors.fgMuted }]}
          numberOfLines={1}
        >
          {[code.issuer, code.account].filter(Boolean).join(" · ") || "No name"}
        </Text>
        <Text style={[styles.code, { color: ending ? colors.del : colors.fg }]}>
          {otp
            ? `${otp.code.slice(0, half)} ${otp.code.slice(half)}`
            : "Not a valid key"}
        </Text>
        {otp ? (
          <View style={[styles.track, { backgroundColor: colors.raised }]}>
            <View
              style={[
                styles.bar,
                {
                  width: `${(otp.left / otp.period) * 100}%`,
                  backgroundColor: ending ? colors.del : colors.accent,
                },
              ]}
            />
          </View>
        ) : null}
      </View>
      <Icon
        name={copied ? "check" : "copy"}
        color={copied ? colors.accent : colors.fgSubtle}
        size={20}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  text: { flex: 1, gap: 4 },
  issuer: { fontFamily: fonts.medium, fontSize: 14 },
  code: { fontFamily: fonts.monoMedium, fontSize: 30, letterSpacing: 2 },
  track: { height: 3, borderRadius: 2, overflow: "hidden" },
  bar: { height: 3 },
});
