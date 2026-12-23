import type { EntryData, EntryInput } from "~/features/api/types";
import { useState } from "react";
import { Alert } from "react-native";
import { isApiError } from "~/features/api/client";
import { useSaveEntry as useSaveMutation } from "~/features/api/queries";

// The group polls, so the entry can change while its form is open. The save names the revision
// the form opened with. After a conflict the next save keeps this version on purpose, as on the web.
export function useSaveEntry(entry: EntryData | undefined) {
  const save = useSaveMutation();
  const [baseRevision, setBaseRevision] = useState(entry?.revision);

  function submit(
    input: Omit<EntryInput, "baseRevision">,
    onSaved: () => void,
  ) {
    save.mutate(
      { ...input, baseRevision },
      {
        onSuccess: onSaved,
        onError: (error) => {
          if (!isApiError(error, "conflict"))
            return Alert.alert("Could not save", error.message);
          setBaseRevision(undefined);
          Alert.alert(
            "Changed after you opened it",
            `${error.message} Save again to keep your version.`,
          );
        },
      },
    );
  }

  return { submit, isPending: save.isPending };
}
