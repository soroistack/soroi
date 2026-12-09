import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

// The changes a list makes. Each one refreshes every list and the storage meter.
export function useNodeActions() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries(trpc.nodes.pathFilter());
  const options = {
    onSuccess: refresh,
    onError: (error: { message: string }) => toast.error(error.message),
  };
  const rename = useMutation(trpc.nodes.rename.mutationOptions(options));
  const createFolder = useMutation(
    trpc.nodes.createFolder.mutationOptions(options),
  );
  const move = useMutation(trpc.nodes.move.mutationOptions(options));
  const trash = useMutation(
    trpc.nodes.trashItems.mutationOptions({
      ...options,
      onSuccess: async (result) => {
        await refresh();
        toast.success(
          result.trashed === 1
            ? "Moved to the trash."
            : `Moved ${result.trashed} items to the trash.`,
        );
      },
    }),
  );
  return { rename, createFolder, move, trash, refresh };
}
