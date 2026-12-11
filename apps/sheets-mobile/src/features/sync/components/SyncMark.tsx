import { ActivityIndicator, StyleSheet, View } from "react-native";
import { syncNow, useSyncStatus } from "~/features/sync/engine";
import { useColors } from "~/features/theme/theme";
import { HeaderButton } from "~/features/ui/components/HeaderButton";

/** A spinner while syncing, a cloud with a slash while offline, a dot while changes wait. */
export function SyncMark({ dirty }: { dirty: boolean }) {
  const colors = useColors();
  const status = useSyncStatus();
  if (status.syncing)
    return (
      <View style={styles.box}>
        <ActivityIndicator size="small" color={colors.fgSubtle} />
      </View>
    );
  if (status.error)
    return (
      <HeaderButton
        icon="offline"
        label="Offline. Changes stay on this phone. Tap to try again."
        onPress={() => void syncNow()}
      />
    );
  if (dirty)
    return (
      <View
        style={styles.box}
        accessibilityLabel="Changes wait for the next sync"
      >
        <View style={[styles.dot, { backgroundColor: colors.fgSubtle }]} />
      </View>
    );
  return <View style={styles.box} />;
}

const styles = StyleSheet.create({
  box: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
