import { StyleSheet, Text, View } from "react-native";
import { useChat } from "~/features/chat/store";
import { useSyncStatus } from "~/features/sync/status";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

/** Says that the phone is offline, and how much waits for the connection. */
export function ConnectionNote() {
  const colors = useColors();
  const { online } = useSyncStatus();
  const waiting = useChat(
    (state) => state.outbox.filter((item) => !item.error).length,
  );
  if (online !== false) return null;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.note, { backgroundColor: colors.surface }]}
    >
      <Icon name="offline" color={colors.fgMuted} size={16} />
      <Text style={[styles.text, { color: colors.fgMuted }]}>
        {waiting
          ? `Offline. ${waiting} ${waiting === 1 ? "message waits" : "messages wait"} to be sent.`
          : "Offline. You can read and write as usual."}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  note: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 12,
    marginBottom: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.control,
  },
  text: { flexShrink: 1, fontFamily: fonts.body, fontSize: 13 },
});
