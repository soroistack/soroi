import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

// Changes to photos touch several lists at once (timeline, favorites, albums), so every query reloads.
export function useMediaActions() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries();
  const fail = (error: { message: string }) => toast.error(error.message);

  const favorite = useMutation(
    trpc.media.setFavorite.mutationOptions({
      onSuccess: refresh,
      onError: fail,
    }),
  );
  const restore = useMutation(
    trpc.media.restore.mutationOptions({ onSuccess: refresh, onError: fail }),
  );
  const trash = useMutation(
    trpc.media.trashItems.mutationOptions({
      onError: fail,
      onSuccess: async (_data, input) => {
        await refresh();
        toast.success(
          input.ids.length === 1
            ? "Moved to the trash"
            : `${input.ids.length} moved to the trash`,
          {
            action: {
              label: "Undo",
              onClick: () => restore.mutate({ ids: input.ids }),
            },
          },
        );
      },
    }),
  );
  const deleteForever = useMutation(
    trpc.media.deleteForever.mutationOptions({
      onError: fail,
      onSuccess: async (count) => {
        await refresh();
        toast.success(
          count === 1 ? "Deleted for good" : `${count} deleted for good`,
        );
      },
    }),
  );

  return {
    setFavorite: (ids: string[], value: boolean) =>
      favorite.mutateAsync({ ids, favorite: value }),
    trash: (ids: string[]) => trash.mutateAsync({ ids }),
    restore: async (ids: string[]) => {
      await restore.mutateAsync({ ids });
      toast.success(ids.length === 1 ? "Restored" : `${ids.length} restored`);
    },
    deleteForever: (ids?: string[]) => deleteForever.mutateAsync({ ids }),
    busy:
      favorite.isPending ||
      trash.isPending ||
      restore.isPending ||
      deleteForever.isPending,
  };
}
