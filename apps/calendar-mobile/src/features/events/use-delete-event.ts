import type { Occurrence } from "~/features/api/types";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { router } from "expo-router";
import { Alert } from "react-native";
import { useDeleteEvent } from "~/features/api/queries";

/** Asks first, then deletes the event. A repeating event goes with all its repeats, as on the web. */
export function useConfirmDelete(occurrence: Occurrence | null | undefined) {
  const remove = useDeleteEvent();

  function confirm() {
    if (!occurrence) return;
    const what = occurrence.kind === "birthday" ? "birthday" : "event";
    Alert.alert(
      `Delete this ${what}?`,
      occurrence.repeat !== "none" && occurrence.kind !== "birthday"
        ? "Every repeat of it goes too."
        : undefined,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () =>
            remove.mutate(
              { eventId: occurrence.id },
              {
                onSuccess: () => {
                  void notificationAsync(NotificationFeedbackType.Success);
                  router.back();
                },
                onError: (error) =>
                  Alert.alert("Could not delete", error.message),
              },
            ),
        },
      ],
    );
  }

  return { confirm, busy: remove.isPending };
}
