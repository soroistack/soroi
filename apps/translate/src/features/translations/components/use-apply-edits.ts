import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

// Saves edits as one change set, on main or a branch, then refreshes the sheet, history, branches and counts.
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
          queryClient.invalidateQueries({ queryKey: trpc.branches.pathKey() }),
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
