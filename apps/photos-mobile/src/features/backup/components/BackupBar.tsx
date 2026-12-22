import type { Phase } from "~/features/backup/plan";
import type { IconName } from "~/features/ui/components/Icon";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ProgressLine } from "~/features/backup/components/ProgressLine";
import { useBackupStatus } from "~/features/backup/engine";
import { headline } from "~/features/backup/plan";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

const ICONS: Record<Phase, IconName> = {
  off: "pause",
  idle: "cloudDone",
  scanning: "cloud",
  uploading: "cloudUp",
  "waiting-wifi": "pause",
  offline: "offline",
  "no-permission": "alert",
  error: "alert",
};

/** One line over the library that says what the backup does. A tap opens the backup screen. */
export function BackupBar() {
  const colors = useColors();
  const { phase, waiting, current } = useBackupStatus();
  const trouble = phase === "no-permission" || phase === "error";
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push("/backup")}
      style={({ pressed }) => [
        styles.bar,
        { backgroundColor: pressed ? colors.raised : colors.surface },
      ]}
    >
      <View style={styles.row}>
        <Icon
          name={ICONS[phase]}
          color={trouble ? colors.del : colors.accent}
          size={20}
        />
        <Text numberOfLines={1} style={[styles.text, { color: colors.fg }]}>
          {headline(phase, waiting.length)}
        </Text>
        <Text style={[styles.more, { color: colors.fgMuted }]}>Details</Text>
      </View>
      {current ? <ProgressLine value={current.sent / current.size} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    marginHorizontal: 12,
    marginVertical: 6,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 9,
    borderRadius: radius.control,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  text: { flex: 1, fontFamily: fonts.medium, fontSize: 14 },
  more: { fontFamily: fonts.body, fontSize: 13 },
});
