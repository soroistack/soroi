import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";
import { parseTotp, secondsLeft, totpCode } from "~/features/totp/totp";
import { Icon } from "~/features/ui/components/Icon";

/** The current one-time code, refreshed every second, with the seconds it has left. */
export function TotpRow({
  label,
  value,
  copied,
  onCopy,
}: {
  label: string;
  value: string;
  copied: boolean;
  onCopy: (code: string) => void;
}) {
  const colors = useColors();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const totp = parseTotp(value);
  const code = totp ? totpCode(totp, now) : null;
  const left = totp ? secondsLeft(totp, now) : 0;
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text style={[styles.label, { color: colors.fgSubtle }]}>{label}</Text>
        <Text style={[styles.code, { color: code ? colors.fg : colors.del }]}>
          {code
            ? `${code.slice(0, code.length / 2)} ${code.slice(code.length / 2)}`
            : "Not a valid one-time code setup"}
        </Text>
      </View>
      {code ? (
        <>
          <Text
            style={[
              styles.left,
              { color: left <= 5 ? colors.del : colors.fgSubtle },
            ]}
          >
            {left}s
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Copy ${label}`}
            hitSlop={6}
            onPress={() => onCopy(code)}
            style={({ pressed }) => [
              styles.action,
              pressed && { opacity: 0.5 },
            ]}
          >
            <Icon
              name={copied ? "check" : "copy"}
              color={copied ? colors.accent : colors.fgMuted}
              size={18}
            />
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 10,
  },
  text: { flex: 1, gap: 3 },
  label: { fontFamily: fonts.medium, fontSize: 12 },
  code: { fontFamily: fonts.monoMedium, fontSize: 20, letterSpacing: 1 },
  left: { fontFamily: fonts.mono, fontSize: 13, width: 32, textAlign: "right" },
  action: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
});
