import { useState } from "react";
import { Button, ConfirmButton, PageHeader } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Share2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { albumDatesLabel } from "~/features/albums/album-dates";
import { AlbumItemActions } from "~/features/albums/components/AlbumItemActions";
import { AlbumTitle } from "~/features/albums/components/AlbumTitle";
import { ShareAlbumDialog } from "~/features/albums/components/ShareAlbumDialog";
import { sharedLabel } from "~/features/albums/shared-label";
import { MediaBrowser } from "~/features/media/components/MediaBrowser";
import { countLabel } from "~/features/media/count-label";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/albums/$albumId");

export function AlbumPage() {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { albumId } = route.useParams();
  const { today } = route.useLoaderData();
  const { data: album } = useSuspenseQuery(
    trpc.albums.get.queryOptions({ id: albumId }),
  );
  const [sharing, setSharing] = useState(false);
  // The share dialog loads its people on hover or touch of the button, so it opens filled.
  const preloadSharing = () =>
    void queryClient.prefetchQuery(
      trpc.albums.sharing.queryOptions({ id: albumId }),
    );
  const remove = useMutation(
    trpc.albums.delete.mutationOptions({
      onSuccess: async () => {
        await navigate({ to: "/albums" });
        await queryClient.invalidateQueries();
        toast.success("Album deleted. Its photos are still in the library.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const items = album.items;
  const facts = [
    countLabel(items),
    albumDatesLabel(
      items[0]?.takenAt.slice(0, 10) ?? null,
      items.at(-1)?.takenAt.slice(0, 10) ?? null,
    ),
    album.ownerName ? `By ${album.ownerName}` : null,
    album.sharedWith > 0 ? sharedLabel(album.sharedWith) : null,
    album.role === "add" ? "You can add photos" : null,
    album.shareToken ? "Public link on" : null,
  ].filter(Boolean);
  return (
    <MediaBrowser
      key={album.id}
      items={items}
      layout="flat"
      today={today}
      header={
        <div className="flex flex-col gap-3">
          <Link
            to="/albums"
            className="text-fg-muted hover:text-fg inline-flex w-fit items-center gap-1.5 text-sm"
          >
            <ArrowLeft className="size-4" />
            Albums
          </Link>
          <PageHeader
            title={
              <AlbumTitle
                key={album.title}
                id={album.id}
                title={album.title}
                canEdit={album.canEdit}
              />
            }
            description={facts.join(" · ")}
            actions={
              album.canEdit ? (
                <>
                  <Button
                    size="sm"
                    onPointerEnter={preloadSharing}
                    onPointerDown={preloadSharing}
                    onFocus={preloadSharing}
                    onClick={() => setSharing(true)}
                  >
                    <Share2 />
                    Share
                  </Button>
                  <ConfirmButton
                    size="sm"
                    variant="ghost"
                    confirmLabel="Delete the album?"
                    onConfirm={() => remove.mutate({ id: album.id })}
                  >
                    <Trash2 />
                    Delete
                  </ConfirmButton>
                </>
              ) : null
            }
          />
          {sharing ? (
            <ShareAlbumDialog album={album} onClose={() => setSharing(false)} />
          ) : null}
        </div>
      }
      empty={
        <p className="rounded-panel border-line-strong text-fg-muted border border-dashed px-6 py-16 text-center">
          {album.canAdd
            ? "Empty so far. Select photos on the timeline and pick Add to album."
            : "This album is empty."}
        </p>
      }
      selectionActions={
        album.canAdd
          ? (selection) => (
              <AlbumItemActions album={album} selection={selection} />
            )
          : undefined
      }
    />
  );
}
