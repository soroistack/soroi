import type { EntryData, EntryInput } from "~/features/api/types";
import { useState } from "react";
import { randomUUID } from "expo-crypto";
import { Alert } from "react-native";
import { isApiError } from "~/features/api/client";
import { useSaveEntry as useSaveMutation } from "~/features/api/queries";

// The group polls, so the entry can change while its form is open. The save names the revision
// the form opened with. After a conflict the next save keeps this version on purpose, as on the web.
// A new entry keeps one id while its form is open, so saving again after a lost answer makes no second one.
export function useSaveEntry(entry: EntryData | undefined) {
  const save = useSaveMutation();
  const [newId] = useState(() => (entry ? undefined : randomUUID()));
  const [baseRevision, setBaseRevision] = useState(entry?.revision);

  function submit(
    input: Omit<EntryInput, "baseRevision" | "id">,
    onSaved: () => void,
  ) {
    save.mutate(
      { ...input, id: newId, baseRevision },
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
