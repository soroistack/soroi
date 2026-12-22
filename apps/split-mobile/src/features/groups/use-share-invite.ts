import { Alert, Share } from "react-native";
import { useMakeInviteLink } from "~/features/api/queries";

/** Makes a link for one guest and opens the phone's share sheet with it. */
export function useShareInvite(groupName: string) {
  const make = useMakeInviteLink();

  function share(personId: string) {
    make.mutate(
      { personId },
      {
        onSuccess: ({ url }) =>
          void Share.share({
            message: `Join "${groupName}" on Soroi Split, so we both see who owes what: ${url}`,
          }),
        onError: (error) => Alert.alert("No link made", error.message),
      },
    );
  }

  return { share, isPending: make.isPending };
}
