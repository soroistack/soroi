import type { EntryData } from "~/features/api/types";
import { router } from "expo-router";
import { Alert } from "react-native";
import { isApiError } from "~/features/api/client";
import { useDeleteEntry as useDeleteMutation } from "~/features/api/queries";
import { offerUndo } from "~/features/entries/undo";

/** Asks first, deletes, closes the sheet and offers Undo on the group screen. */
export function useDeleteEntry(groupId: string) {
  const remove = useDeleteMutation();

  // Sends the revision the form opened with, so a delete never removes someone else's newer edit unseen.
  function confirm(entry: EntryData, label: string) {
    Alert.alert(`Delete ${label}?`, "You can undo it for a few seconds.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () =>
          remove.mutate(
            { entryId: entry.id, baseRevision: entry.revision },
            {
              onSuccess: () => {
                offerUndo({ groupId, entryId: entry.id, label });
                router.back();
              },
              onError: (error) =>
                Alert.alert(
                  isApiError(error, "conflict")
                    ? "Changed after you opened it"
                    : "Could not delete",
                  error.message,
                ),
            },
          ),
      },
    ]);
  }

  return { confirm, isPending: remove.isPending };
}
