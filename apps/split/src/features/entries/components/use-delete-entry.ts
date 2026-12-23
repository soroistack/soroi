import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { useRefresh } from "~/features/groups/components/use-refresh";
import { useTRPC } from "~/platform/trpc-client";

// Deletes an entry and offers to bring it back from the message.
export function useDeleteEntry(groupId: string, onDone: () => void) {
  const trpc = useTRPC();
  const refresh = useRefresh(groupId);
  const restore = useMutation(
    trpc.entries.restore.mutationOptions({
      onSuccess: () => refresh(),
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.entries.delete.mutationOptions({
      onSuccess: async (_, { entryId }) => {
        await refresh();
        onDone();
        toast("Deleted.", {
          action: {
            label: "Undo",
            onClick: () => restore.mutate({ entryId }),
          },
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return remove;
}
