import { router } from "expo-router";
import { Alert } from "react-native";
import { useDeleteEntry as useDeleteMutation } from "~/features/api/queries";
import { offerUndo } from "~/features/entries/undo";

/** Asks first, deletes, closes the sheet and offers Undo on the group screen. */
export function useDeleteEntry(groupId: string) {
  const remove = useDeleteMutation();

  function confirm(entryId: string, label: string) {
    Alert.alert(`Delete ${label}?`, "You can undo it for a few seconds.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () =>
          remove.mutate(
            { entryId },
            {
              onSuccess: () => {
                offerUndo({ groupId, entryId, label });
                router.back();
              },
              onError: (error) =>
                Alert.alert("Could not delete", error.message),
            },
          ),
      },
    ]);
  }

  return { confirm, isPending: remove.isPending };
}
