import type { Selection } from "~/features/media/use-selection";
import type { AlbumDetail } from "~/platform/router-types";
import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImageIcon, Minus } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

export function AlbumItemActions({
  album,
  selection,
}: {
  album: AlbumDetail;
  selection: Selection;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const ids = [...selection.ids];
  const done = (text: string) => async () => {
    await queryClient.invalidateQueries();
    selection.clear();
    toast.success(text);
  };
  const fail = (error: { message: string }) => toast.error(error.message);
  const remove = useMutation(
    trpc.albums.remove.mutationOptions({
      onSuccess: done("Removed from the album"),
      onError: fail,
    }),
  );
  const cover = useMutation(
    trpc.albums.update.mutationOptions({
      onSuccess: done("Cover set"),
      onError: fail,
    }),
  );
  return (
    <>
      {album.canEdit && ids.length === 1 ? (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => cover.mutate({ id: album.id, coverId: ids[0] })}
        >
          <ImageIcon />
          <span className="hidden sm:inline">Make cover</span>
        </Button>
      ) : null}
      <Button
        size="sm"
        variant="ghost"
        loading={remove.isPending}
        onClick={() => remove.mutate({ id: album.id, mediaIds: ids })}
      >
        <Minus />
        <span className="hidden sm:inline">Remove from album</span>
      </Button>
    </>
  );
}
