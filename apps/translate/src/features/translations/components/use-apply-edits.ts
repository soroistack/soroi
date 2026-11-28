import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

// Saves edits as one change set, then refreshes the sheet, history, drafts and counts.
export function useApplyEdits(onSaved?: () => void) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useMutation(
    trpc.translations.save.mutationOptions({
      onSuccess: async (result) => {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: trpc.translations.pathKey(),
          }),
          queryClient.invalidateQueries({ queryKey: trpc.projects.pathKey() }),
        ]);
        toast.success(
          result.changeSet
            ? `Saved as change #${result.changeSet.number}`
            : "Nothing changed",
        );
        onSaved?.();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
}
