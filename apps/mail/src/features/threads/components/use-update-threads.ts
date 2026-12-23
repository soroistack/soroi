import type { Place } from "~/features/threads/server/schema";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

const DONE: Record<Place, string> = {
  inbox: "Moved to the inbox.",
  archive: "Archived.",
  trash: "Moved to the trash.",
};

export function useUpdateThreads() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const update = useMutation(
    trpc.threads.update.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(trpc.threads.pathFilter()),
      onError: (error) => toast.error(error.message),
    }),
  );
  return {
    update,
    move: (ids: string[], place: Place) =>
      update.mutate(
        { ids, place },
        { onSuccess: () => toast.success(DONE[place]) },
      ),
  };
}
