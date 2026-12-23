import type { EntryData } from "~/features/entries/group-data";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { useRefresh } from "~/features/groups/components/use-refresh";
import { useTRPC } from "~/platform/trpc-client";

// The group page polls, so the entry can change while its dialog is open. The save names the
// revision the dialog opened with. After a conflict the next save keeps this version on purpose.
// A new entry keeps one id while its dialog is open, so saving again after a lost answer makes no second one.
export function useSaveEntry(
  groupId: string,
  entry: EntryData | undefined,
  onSaved: () => void,
) {
  const trpc = useTRPC();
  const refresh = useRefresh(groupId);
  const [baseRevision, setBaseRevision] = useState(entry?.revision);
  const [newId] = useState(() => (entry ? undefined : crypto.randomUUID()));
  const save = useMutation(
    trpc.entries.save.mutationOptions({
      onSuccess: async () => {
        await refresh();
        onSaved();
      },
      onError: async (error) => {
        if (error.data?.code !== "CONFLICT") return toast.error(error.message);
        setBaseRevision(undefined);
        toast.error(error.message, {
          description: "Save again to keep your version.",
        });
        await refresh();
      },
    }),
  );
  return { save, baseRevision, newId };
}
