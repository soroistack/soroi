import type { MediaItem } from "~/features/media/media-item";
import { useEffect, useState } from "react";
import { cn } from "@soroi/ui";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  Info,
  Lock,
  LockOpen,
  Plus,
  Trash2,
} from "lucide-react";
import { AddToAlbumDialog } from "~/features/albums/components/AddToAlbumDialog";
import { ViewerButton } from "~/features/media/components/ViewerButton";
import { ViewerInfo } from "~/features/media/components/ViewerInfo";
import { fullDateLabel } from "~/features/media/dates";
import { mediaUrl } from "~/features/media/media-item";
import { useMediaActions } from "~/features/media/use-media-actions";
import { usePrivateActions } from "~/features/private/use-private-actions";
import { useTRPC } from "~/platform/trpc-client";

// Full screen, over the page that opened it. Arrows walk the page's own list.
export function PhotoViewer({
  items,
  photoId,
  onMove,
  onClose,
  shareToken,
}: {
  items: MediaItem[];
  photoId: string;
  onMove: (id: string) => void;
  onClose: () => void;
  // Public album links: no session, so no details and no changes.
  shareToken?: string;
}) {
  const trpc = useTRPC();
  const actions = useMediaActions();
  const privateActions = usePrivateActions();
  const [infoOpen, setInfoOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const index = items.findIndex((item) => item.id === photoId);
  const item = items[index];
  const previous = items[index - 1];
  const next = items[index + 1];
  const detail = useQuery({
    ...trpc.media.get.queryOptions({ id: photoId }),
    enabled: !shareToken && Boolean(item),
  });
  const canEdit = !shareToken && (detail.data?.canEdit ?? false);
  const isPrivate = !shareToken && (detail.data?.locked ?? false);

  // The item leaves this list, so the viewer moves on to a neighbour.
  async function moveAway(change: (ids: string[]) => Promise<unknown>) {
    if (!item) return;
    const after = next ?? previous;
    await change([item.id]);
    if (after) onMove(after.id);
    else onClose();
  }

  async function trashCurrent() {
    if (canEdit) await moveAway(actions.trash);
  }

  // Arrow keys, Escape and a few letters work anywhere while the viewer is open.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target?.closest("input, textarea, [role=dialog] [contenteditable]") ||
        event.metaKey ||
        event.ctrlKey
      )
        return;
      if (event.key === "Escape" && !adding) onClose();
      else if (event.key === "ArrowLeft" && previous) onMove(previous.id);
      else if (event.key === "ArrowRight" && next) onMove(next.id);
      else if (event.key === "i") setInfoOpen((value) => !value);
      else if (event.key === "f" && canEdit && item)
        void actions.setFavorite([item.id], !item.favorite);
      else if ((event.key === "Delete" || event.key === "#") && canEdit)
        void trashCurrent();
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!item) return null;
  // No portal: a ?photo= link renders the viewer on the server, where there is no document.
  // The neighbours' previews load as hidden images, so the arrows show the next picture at once.
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.fileName}
      className="fixed inset-0 z-50 flex bg-black text-white"
    >
      <div className="relative flex min-w-0 flex-1 flex-col">
        <div className="absolute inset-x-0 top-0 z-10 flex items-center gap-1 bg-linear-to-b from-black/70 to-transparent p-2 pb-8">
          <ViewerButton onClick={onClose} aria-label="Close">
            <ArrowLeft />
          </ViewerButton>
          <p className="min-w-0 flex-1 truncate px-2 text-sm text-white/75">
            {fullDateLabel(item.takenAt)}
          </p>
          {canEdit ? (
            <ViewerButton
              onClick={() =>
                void actions.setFavorite([item.id], !item.favorite)
              }
              aria-label={
                item.favorite ? "Remove from favorites" : "Add to favorites"
              }
              aria-pressed={item.favorite}
            >
              <Heart className={cn(item.favorite && "fill-current")} />
            </ViewerButton>
          ) : null}
          {canEdit ? (
            <ViewerButton
              onClick={() => setAdding(true)}
              aria-label="Add to album"
            >
              <Plus />
            </ViewerButton>
          ) : null}
          <a
            href={mediaUrl(item.id, "download", shareToken)}
            aria-label="Download the original"
            className="grid size-10 place-items-center rounded-full text-white/85 hover:bg-white/12 hover:text-white [&_svg]:size-5"
          >
            <Download />
          </a>
          {shareToken ? null : (
            <ViewerButton
              onClick={() => setInfoOpen((value) => !value)}
              aria-label="Info"
              aria-pressed={infoOpen}
            >
              <Info />
            </ViewerButton>
          )}
          {canEdit ? (
            <ViewerButton
              onClick={() => void moveAway(privateActions.moveIn)}
              aria-label="Move to Private"
            >
              <Lock />
            </ViewerButton>
          ) : null}
          {isPrivate ? (
            <ViewerButton
              onClick={() => void moveAway(privateActions.moveOut)}
              aria-label="Move to Photos"
            >
              <LockOpen />
            </ViewerButton>
          ) : null}
          {canEdit ? (
            <ViewerButton
              onClick={() => void trashCurrent()}
              aria-label="Move to the trash"
            >
              <Trash2 />
            </ViewerButton>
          ) : null}
        </div>

        <div className="relative grid min-h-0 flex-1 place-items-center overflow-hidden">
          {item.kind === "video" ? (
            <video
              key={item.id}
              src={mediaUrl(item.id, "original", shareToken)}
              poster={
                item.hasThumb
                  ? mediaUrl(item.id, "preview", shareToken)
                  : undefined
              }
              controls
              autoPlay
              playsInline
              className="absolute inset-0 size-full"
            />
          ) : item.hasThumb ? (
            <img
              key={item.id}
              src={mediaUrl(item.id, "preview", shareToken)}
              alt={item.fileName}
              className="absolute inset-0 size-full object-contain select-none"
              style={{
                backgroundImage: `url(${mediaUrl(item.id, "thumb", shareToken)})`,
                backgroundSize: "contain",
                backgroundRepeat: "no-repeat",
                backgroundPosition: "center",
              }}
            />
          ) : (
            <div className="flex flex-col items-center gap-3 text-center text-white/70">
              <p>No preview for {item.fileName}.</p>
              <a
                href={mediaUrl(item.id, "download", shareToken)}
                className="text-white underline underline-offset-4"
              >
                Download the original
              </a>
            </div>
          )}
          {previous ? (
            <ViewerButton
              onClick={() => onMove(previous.id)}
              aria-label="Previous"
              className="absolute top-1/2 left-2 -translate-y-1/2 bg-black/30"
            >
              <ChevronLeft />
            </ViewerButton>
          ) : null}
          {next ? (
            <ViewerButton
              onClick={() => onMove(next.id)}
              aria-label="Next"
              className="absolute top-1/2 right-2 -translate-y-1/2 bg-black/30"
            >
              <ChevronRight />
            </ViewerButton>
          ) : null}
        </div>
        {[previous, next].map((neighbour) =>
          neighbour?.hasThumb && neighbour.kind === "photo" ? (
            <img
              key={neighbour.id}
              src={mediaUrl(neighbour.id, "preview", shareToken)}
              alt=""
              className="hidden"
            />
          ) : null,
        )}
      </div>
      {infoOpen && detail.data ? (
        <ViewerInfo detail={detail.data} onClose={() => setInfoOpen(false)} />
      ) : null}
      {adding ? (
        <AddToAlbumDialog
          mediaIds={[item.id]}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </div>
  );
}
