import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

/** One value with its label. Secrets show as dots until revealed; every value can be copied. */
export function FieldRow({
  label,
  value,
  secret = false,
  multiline = false,
  copied,
  onCopy,
  onOpen,
  onReveal,
}: {
  label: string;
  value: string;
  secret?: boolean;
  multiline?: boolean;
  copied: boolean;
  onCopy: () => void;
  onOpen?: () => void;
  onReveal?: () => void;
}) {
  const colors = useColors();
  const [shown, setShown] = useState(false);
  const hidden = secret && !shown;
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text style={[styles.label, { color: colors.fgSubtle }]}>{label}</Text>
        <Text
          selectable={!hidden}
          numberOfLines={hidden ? 1 : multiline ? undefined : 3}
          style={[
            styles.value,
            { color: colors.fg },
            (secret || multiline) && styles.mono,
          ]}
        >
          {hidden ? "••••••••••••" : value || " "}
        </Text>
      </View>
      {secret ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={shown ? `Hide ${label}` : `Show ${label}`}
          hitSlop={6}
          onPress={() => {
            if (!shown) onReveal?.();
            setShown(!shown);
          }}
          style={({ pressed }) => [styles.action, pressed && { opacity: 0.5 }]}
        >
          <Icon
            name={shown ? "eyeOff" : "eye"}
            color={colors.fgMuted}
            size={18}
          />
        </Pressable>
      ) : null}
      {onOpen ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open ${value}`}
          hitSlop={6}
          onPress={onOpen}
          style={({ pressed }) => [styles.action, pressed && { opacity: 0.5 }]}
        >
          <Icon name="open" color={colors.fgMuted} size={18} />
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Copy ${label}`}
        hitSlop={6}
        onPress={onCopy}
        style={({ pressed }) => [styles.action, pressed && { opacity: 0.5 }]}
      >
        <Icon
          name={copied ? "check" : "copy"}
          color={copied ? colors.accent : colors.fgMuted}
          size={18}
        />
      </Pressable>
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
  value: { fontFamily: fonts.body, fontSize: 16 },
  mono: { fontFamily: fonts.mono, fontSize: 15 },
  action: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
});
