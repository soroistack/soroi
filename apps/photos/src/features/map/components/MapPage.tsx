import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { MapPinOff } from "lucide-react";
import { PhotoMap } from "~/features/map/components/PhotoMap";
import { PhotoViewer } from "~/features/media/components/PhotoViewer";
import { TileGroup } from "~/features/media/components/TileGroup";
import { usePhotoParam } from "~/features/media/use-photo-param";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/map");

// The map on one side, the photos it shows on the other. Moving the map filters the list.
export function MapPage() {
  const trpc = useTRPC();
  const { focus } = route.useSearch();
  const { data: items } = useSuspenseQuery(trpc.media.places.queryOptions());
  const [inView, setInView] = useState<string[] | null>(null);
  const viewer = usePhotoParam();
  const shown = inView
    ? items.filter((item) => inView.includes(item.id))
    : items;

  if (items.length === 0) {
    return (
      <div className="text-fg-muted flex flex-col items-center gap-2 px-6 py-24 text-center">
        <MapPinOff className="text-fg-subtle size-8" />
        <p>
          No photos with a location yet. Phones save it when location is on for
          the camera.
        </p>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col md:flex-row">
      <div className="h-1/2 min-h-0 md:h-full md:flex-1">
        <PhotoMap
          items={items}
          focusId={focus}
          onView={setInView}
          onOpen={viewer.open}
        />
      </div>
      <aside className="border-line flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto border-t p-4 [--row:6.5rem] md:w-md md:flex-none md:border-t-0 md:border-l">
        <p className="text-fg-muted text-sm">
          {shown.length} of {items.length} in view
        </p>
        <TileGroup items={shown} selection={null} />
      </aside>
      {viewer.photoId ? (
        <PhotoViewer
          items={
            shown.some((item) => item.id === viewer.photoId) ? shown : items
          }
          photoId={viewer.photoId}
          onMove={viewer.move}
          onClose={viewer.close}
        />
      ) : null}
    </div>
  );
}
