import type { MediaItem } from "~/features/media/media-item";
import type { Selection } from "~/features/media/use-selection";
import { useState } from "react";
import { Button } from "@soroi/ui";
import { Heart, HeartOff, Lock, Plus, Trash2 } from "lucide-react";
import { AddToAlbumDialog } from "~/features/albums/components/AddToAlbumDialog";
import { useMediaActions } from "~/features/media/use-media-actions";
import { usePrivateActions } from "~/features/private/use-private-actions";

// Selection actions on the person's own photos: album, favorite, private, trash.
export function LibraryActions({
  selection,
  items,
}: {
  selection: Selection;
  items: MediaItem[];
}) {
  const actions = useMediaActions();
  const privateActions = usePrivateActions();
  const [adding, setAdding] = useState(false);
  const ids = [...selection.ids];
  const allFavorite = items
    .filter((item) => selection.ids.has(item.id))
    .every((item) => item.favorite);
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
        <Plus />
        <span className="hidden sm:inline">Add to album</span>
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={actions.busy}
        onClick={() =>
          void actions.setFavorite(ids, !allFavorite).then(selection.clear)
        }
      >
        {allFavorite ? <HeartOff /> : <Heart />}
        <span className="hidden sm:inline">
          {allFavorite ? "Unfavorite" : "Favorite"}
        </span>
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={privateActions.busy}
        onClick={() => void privateActions.moveIn(ids).then(selection.clear)}
      >
        <Lock />
        <span className="hidden sm:inline">Move to Private</span>
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={actions.busy}
        onClick={() => void actions.trash(ids).then(selection.clear)}
      >
        <Trash2 />
        <span className="hidden sm:inline">Trash</span>
      </Button>
      {adding ? (
        <AddToAlbumDialog
          mediaIds={ids}
          onClose={() => setAdding(false)}
          onDone={selection.clear}
        />
      ) : null}
    </>
  );
}
