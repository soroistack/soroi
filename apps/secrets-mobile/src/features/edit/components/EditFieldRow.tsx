import type { ItemField } from "@soroi/secrets-crypto";
import { useState } from "react";
import { selectionAsync } from "expo-haptics";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { generatePassword } from "~/features/generator/password";
import { QrCamera } from "~/features/import/components/QrCamera";
import { singleCode } from "~/features/import/scanned-codes";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

const FIXED = new Set(["password", "env"]);

/** One field of the form. Fixed fields keep their label; added fields can be renamed or removed. */
export function EditFieldRow({
  field,
  multiline,
  onChange,
  onRemove,
}: {
  field: ItemField;
  multiline: boolean;
  onChange: (patch: Partial<ItemField>) => void;
  onRemove: () => void;
}) {
  const colors = useColors();
  const [shown, setShown] = useState(!field.value);
  const [focused, setFocused] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const secret = field.type === "secret";
  const totp = field.type === "totp";

  function scanned(text: string) {
    const found = singleCode(text);
    if ("error" in found) return setScanError(found.error);
    onChange({ value: found.otp });
    setScanError(null);
    setScanning(false);
  }

  const fixed = FIXED.has(field.id);
  return (
    <View
      style={[
        styles.box,
        { backgroundColor: focused ? colors.selected : colors.surface },
      ]}
    >
      <View style={styles.head}>
        <TextInput
          value={field.label}
          editable={!fixed}
          onChangeText={(label) => onChange({ label })}
          placeholder="Label"
          placeholderTextColor={colors.fgSubtle}
          style={[styles.label, { color: colors.fgMuted }]}
        />
        {secret && !multiline ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Make a strong password"
            hitSlop={6}
            onPress={() => {
              void selectionAsync();
              onChange({ value: generatePassword() });
              setShown(true);
            }}
            style={styles.action}
          >
            <Icon name="dice" color={colors.fgMuted} size={18} />
          </Pressable>
        ) : null}
        {secret && !multiline ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={shown ? "Hide" : "Show"}
            hitSlop={6}
            onPress={() => setShown(!shown)}
            style={styles.action}
          >
            <Icon
              name={shown ? "eyeOff" : "eye"}
              color={colors.fgMuted}
              size={18}
            />
          </Pressable>
        ) : null}
        {totp ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              scanning ? "Stop the camera" : "Scan the QR code"
            }
            hitSlop={6}
            onPress={() => {
              setScanning(!scanning);
              setScanError(null);
            }}
            style={styles.action}
          >
            <Icon
              name="scan"
              color={scanning ? colors.accent : colors.fgMuted}
              size={18}
            />
          </Pressable>
        ) : null}
        {fixed ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${field.label}`}
            hitSlop={6}
            onPress={onRemove}
            style={styles.action}
          >
            <Icon name="close" color={colors.fgMuted} size={18} />
          </Pressable>
        )}
      </View>
      {scanning ? <QrCamera onCode={scanned} /> : null}
      {scanError ? (
        <Text style={[styles.error, { color: colors.del }]}>{scanError}</Text>
      ) : null}
      <TextInput
        value={field.value}
        onChangeText={(value) => onChange({ value })}
        secureTextEntry={secret && !shown && !multiline}
        multiline={multiline}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        importantForAutofill="no"
        spellCheck={false}
        placeholder={
          totp ? "otpauth://… or the setup key" : multiline ? "KEY=value" : ""
        }
        placeholderTextColor={colors.fgSubtle}
        selectionColor={colors.accent}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.value,
          { color: colors.fg },
          (secret || totp) && styles.mono,
          multiline && styles.multiline,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: radius.control,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 2,
  },
  head: { flexDirection: "row", alignItems: "center" },
  label: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 13,
    paddingVertical: 2,
  },
  action: {
    width: 32,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  value: {
    minHeight: 32,
    fontFamily: fonts.body,
    fontSize: 16,
    paddingVertical: 4,
  },
  error: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  mono: { fontFamily: fonts.mono, fontSize: 15 },
  multiline: { minHeight: 140, textAlignVertical: "top" },
});
