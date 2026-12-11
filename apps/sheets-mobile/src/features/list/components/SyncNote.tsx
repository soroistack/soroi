import { Pressable, StyleSheet, Text } from "react-native";
import { clearConflicts, useSyncStatus } from "~/features/sync/engine";
import { fonts, useColors } from "~/features/theme/theme";

/** One line under the header when the phone is offline, or when a sync kept a sheet twice. */
export function SyncNote() {
  const colors = useColors();
  const status = useSyncStatus();
  if (status.conflicts > 0)
    return (
      <Pressable
        accessibilityRole="button"
        onPress={clearConflicts}
        style={[styles.note, { backgroundColor: colors.surface }]}
      >
        <Text style={[styles.text, { color: colors.fg }]}>
          {status.conflicts === 1
            ? "A sheet changed here and elsewhere. Both copies are kept: yours ends in “(this phone)”."
            : `${status.conflicts} sheets changed here and elsewhere. Both copies are kept: yours end in “(this phone)”.`}{" "}
          Tap to hide.
        </Text>
      </Pressable>
    );
  if (status.error)
    return (
      <Text style={[styles.note, styles.text, { color: colors.fgMuted }]}>
        Offline. Your changes stay on this phone and sync later.
      </Text>
    );
  return null;
}

const styles = StyleSheet.create({
  note: { marginHorizontal: 16, marginTop: 4, padding: 10, borderRadius: 8 },
  text: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
});
