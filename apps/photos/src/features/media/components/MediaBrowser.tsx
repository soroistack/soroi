import type { ReactNode } from "react";
import type { MediaItem } from "~/features/media/media-item";
import type { Selection } from "~/features/media/use-selection";
import { PhotoGrid } from "~/features/media/components/PhotoGrid";
import { PhotoViewer } from "~/features/media/components/PhotoViewer";
import { SelectionBar } from "~/features/media/components/SelectionBar";
import { TileGroup } from "~/features/media/components/TileGroup";
import { TimelineScrubber } from "~/features/media/components/TimelineScrubber";
import { gridOrder, groupByMonth } from "~/features/media/grouping";
import { usePhotoParam } from "~/features/media/use-photo-param";
import { useSelection } from "~/features/media/use-selection";

// A page of photos: its heading (or the selection bar), the grid and the viewer.
// "days" groups by month and day like the timeline; "flat" keeps the given order, like an album.
export function MediaBrowser({
  items,
  layout,
  today,
  header,
  above,
  empty,
  selectionActions,
  shareToken,
}: {
  items: MediaItem[];
  layout: "days" | "flat";
  today: string;
  header: ReactNode;
  above?: ReactNode;
  empty?: ReactNode;
  selectionActions?: (selection: Selection) => ReactNode;
  shareToken?: string;
}) {
  const months = layout === "days" ? groupByMonth(items) : [];
  const order = layout === "days" ? gridOrder(months) : items;
  const selection = useSelection(order.map((item) => item.id));
  const viewer = usePhotoParam();
  const canSelect = Boolean(selectionActions);

  return (
    <div className="flex w-full">
      <div className="mx-auto flex max-w-screen-2xl min-w-0 flex-1 flex-col gap-6 px-4 pb-16 md:px-6">
        {selection.active && selectionActions ? (
          <SelectionBar count={selection.ids.size} onClear={selection.clear}>
            {selectionActions(selection)}
          </SelectionBar>
        ) : (
          <div className="pt-6">{header}</div>
        )}
        {above}
        {items.length === 0 ? (
          empty
        ) : layout === "days" ? (
          <PhotoGrid
            months={months}
            today={today}
            selection={canSelect ? selection : null}
          />
        ) : (
          <TileGroup
            items={order}
            selection={canSelect ? selection : null}
            shareToken={shareToken}
          />
        )}
      </div>
      {layout === "days" ? <TimelineScrubber months={months} /> : null}
      {viewer.photoId ? (
        <PhotoViewer
          items={order}
          photoId={viewer.photoId}
          onMove={viewer.move}
          onClose={viewer.close}
          shareToken={shareToken}
        />
      ) : null}
    </div>
  );
}
