import type { MediaItem } from "~/features/media/media-item";
import type { Selection } from "~/features/media/use-selection";
import { PhotoTile } from "~/features/media/components/PhotoTile";

export function TileGroup({
  items,
  selection,
  shareToken,
}: {
  items: MediaItem[];
  selection: Selection | null;
  shareToken?: string;
}) {
  return (
    <div className="photo-row">
      {items.map((item) => (
        <PhotoTile
          key={item.id}
          item={item}
          selection={selection}
          shareToken={shareToken}
        />
      ))}
    </div>
  );
}
