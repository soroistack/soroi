import { useState } from "react";
import { setStringAsync } from "expo-clipboard";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

// One tap copies the value. The row shows `display` when the copied text differs from what reads well.
export function CopyRow({
  label,
  value,
  display,
  mono = false,
}: {
  label: string;
  value: string;
  display?: string;
  mono?: boolean;
}) {
  const colors = useColors();
  const [copied, setCopied] = useState(false);

  async function copy() {
    await setStringAsync(value);
    void notificationAsync(NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Copy ${label.toLowerCase()}`}
      onPress={() => void copy()}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? colors.selected : colors.surface },
      ]}
    >
      <View style={styles.main}>
        <Text style={[styles.label, { color: colors.fgSubtle }]}>{label}</Text>
        <Text
          selectable
          style={[
            styles.value,
            { color: colors.fg, fontFamily: mono ? fonts.mono : fonts.body },
          ]}
        >
          {display ?? value}
        </Text>
      </View>
      <View style={styles.action}>
        <Icon
          name={copied ? "check" : "copy"}
          color={copied ? colors.add : colors.fgSubtle}
          size={16}
        />
        <Text
          style={[
            styles.label,
            { color: copied ? colors.add : colors.fgSubtle },
          ]}
        >
          {copied ? "Copied" : "Copy"}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.control,
  },
  main: { flex: 1, gap: 2 },
  label: { fontFamily: fonts.medium, fontSize: 12 },
  value: { fontSize: 15 },
  action: { flexDirection: "row", alignItems: "center", gap: 4 },
});
