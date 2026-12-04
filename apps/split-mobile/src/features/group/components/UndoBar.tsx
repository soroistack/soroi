import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { Alert, Pressable, StyleSheet, Text } from "react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { useRestoreEntry } from "~/features/api/queries";
import { clearUndo, useUndo } from "~/features/entries/undo";
import { easeOut, fonts, radius, useColors } from "~/features/theme/theme";

export function UndoBar({ groupId }: { groupId: string }) {
  const colors = useColors();
  const undo = useUndo();
  const restore = useRestoreEntry();
  if (!undo || undo.groupId !== groupId) return null;

  return (
    <Animated.View
      entering={FadeInDown.duration(220).easing(easeOut)}
      exiting={FadeOutDown.duration(160)}
      style={[
        styles.bar,
        { backgroundColor: colors.surface, borderColor: colors.line },
      ]}
    >
      <Text numberOfLines={1} style={[styles.text, { color: colors.fg }]}>
        Deleted {undo.label}.
      </Text>
      <Pressable
        accessibilityRole="button"
        hitSlop={8}
        onPress={() => {
          clearUndo();
          restore.mutate(
            { entryId: undo.entryId },
            {
              onSuccess: () =>
                void notificationAsync(NotificationFeedbackType.Success),
              onError: (error) => Alert.alert("Could not undo", error.message),
            },
          );
        }}
      >
        <Text style={[styles.action, { color: colors.accent }]}>Undo</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: radius.control,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 44,
  },
  text: { flex: 1, fontFamily: fonts.body, fontSize: 15 },
  action: { fontFamily: fonts.semibold, fontSize: 15 },
});
