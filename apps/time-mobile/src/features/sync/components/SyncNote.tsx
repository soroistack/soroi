import { Pressable, StyleSheet, Text } from "react-native";
import { useData } from "~/features/sync/data";
import { closeRefusals, sync } from "~/features/sync/engine";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

/** Says when the phone is offline, what waits to sync, and which changes the server refused. */
export function SyncNote() {
  const colors = useColors();
  const { status, pending, refusals } = useData();
  return (
    <>
      {refusals.length ? (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Closes the message"
          onPress={closeRefusals}
          style={[styles.note, { backgroundColor: colors.delSoft }]}
        >
          <Text style={[styles.text, { color: colors.del, flex: 1 }]}>
            {refusals.join("\n")}
          </Text>
          <Icon name="close" color={colors.del} size={14} />
        </Pressable>
      ) : null}
      {status.failure && status.online !== false ? (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Tries to sync again"
          onPress={() => void sync()}
          style={[styles.note, { backgroundColor: colors.surface }]}
        >
          <Icon name="offline" color={colors.fgMuted} size={14} />
          <Text style={[styles.text, { color: colors.fgMuted, flex: 1 }]}>
            {status.failure}
          </Text>
        </Pressable>
      ) : null}
      {status.online === false ? (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Tries to sync again"
          onPress={() => void sync()}
          style={[styles.note, { backgroundColor: colors.surface }]}
        >
          <Icon name="offline" color={colors.fgMuted} size={14} />
          <Text style={[styles.text, { color: colors.fgMuted, flex: 1 }]}>
            Offline.{" "}
            {pending
              ? `${pending} ${pending === 1 ? "change waits" : "changes wait"} to sync.`
              : "Changes sync when you are back online."}
          </Text>
        </Pressable>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  note: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
    borderRadius: radius.control,
  },
  text: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
});
