import { StyleSheet, Text, View } from "react-native";
import { ScreenHeader } from "~/features/shell/components/ScreenHeader";
import { ConnectionNote } from "~/features/sync/components/ConnectionNote";
import { useSyncStatus } from "~/features/sync/status";
import { fonts, useColors } from "~/features/theme/theme";

/** A chat the phone does not have: a notice came before the sync, or it is gone. */
export function MissingChat() {
  const colors = useColors();
  const { lastSync } = useSyncStatus();
  return (
    <>
      <ScreenHeader title="Chat" />
      <ConnectionNote />
      <View style={styles.body}>
        <Text style={[styles.text, { color: colors.fgSubtle }]}>
          {lastSync ? "This chat is not here." : "Loading."}
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, alignItems: "center", justifyContent: "center" },
  text: { fontFamily: fonts.body, fontSize: 15 },
});
