import { useState } from "react";
import { Button, cn, inputClasses, Modal } from "@soroi/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Library, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { mediaUrl } from "~/features/media/media-item";
import { useTRPC } from "~/platform/trpc-client";

export function AddToAlbumDialog({
  mediaIds,
  onClose,
  onDone,
}: {
  mediaIds: string[];
  onClose: () => void;
  onDone?: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const albums = useQuery(trpc.albums.list.queryOptions());
  const [newId] = useState(() => crypto.randomUUID());
  const [title, setTitle] = useState("");
  const finish = async (text: string) => {
    await queryClient.invalidateQueries();
    toast.success(text);
    onDone?.();
    onClose();
  };
  const fail = (error: { message: string }) => toast.error(error.message);
  const add = useMutation(
    trpc.albums.add.mutationOptions({
      onSuccess: (count, input) => {
        const name =
          targets.find((album) => album.id === input.id)?.title ?? "the album";
        return finish(
          count === 0 ? `Already in ${name}` : `Added ${count} to ${name}`,
        );
      },
      onError: fail,
    }),
  );
  const create = useMutation(
    trpc.albums.create.mutationOptions({
      onSuccess: (_data, input) =>
        finish(`Made ${input.title.trim() || "the album"}`),
      onError: fail,
    }),
  );
  const targets = [
    ...(albums.data?.own ?? []),
    ...(albums.data?.shared ?? []).filter((album) => album.role === "add"),
  ];
  const noun = mediaIds.length === 1 ? "1 photo" : `${mediaIds.length} photos`;

  return (
    <Modal title={`Add ${noun} to an album`} onClose={onClose}>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate({ id: newId, title, mediaIds });
        }}
      >
        <input
          autoFocus
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="New album name"
          aria-label="New album name"
          className={cn(inputClasses, "h-10")}
        />
        <Button
          type="submit"
          variant="primary"
          loading={create.isPending}
          disabled={!title.trim()}
        >
          <Plus />
          New album
        </Button>
      </form>
      <ul className="-mx-2 flex max-h-96 flex-col overflow-y-auto">
        {albums.isPending ? (
          <li className="text-fg-subtle px-3 py-2 text-sm">Loading albums…</li>
        ) : null}
        {albums.data && targets.length === 0 ? (
          <li className="text-fg-subtle px-3 py-2 text-sm">
            No albums yet. Name one above.
          </li>
        ) : null}
        {targets.map((album) => (
          <li key={album.id}>
            <button
              type="button"
              disabled={add.isPending}
              onClick={() => add.mutate({ id: album.id, mediaIds })}
              className="rounded-control hover:bg-raised flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left"
            >
              {album.coverId ? (
                <img
                  src={mediaUrl(album.coverId, "thumb")}
                  alt=""
                  className="rounded-chip size-10 object-cover"
                />
              ) : (
                <span className="rounded-chip bg-raised text-fg-subtle grid size-10 place-items-center">
                  <Library className="size-4" />
                </span>
              )}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium">
                  {album.title}
                </span>
                <span className="text-fg-subtle text-caption">
                  {album.count} {album.count === 1 ? "item" : "items"}
                  {album.ownerName ? ` · ${album.ownerName}` : ""}
                </span>
              </span>
              {album.role !== "owner" || album.sharedWith > 0 ? (
                <Users className="text-fg-subtle size-4" />
              ) : null}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
