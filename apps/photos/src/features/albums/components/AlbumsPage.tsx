import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Library } from "lucide-react";
import { AlbumTile } from "~/features/albums/components/AlbumTile";
import { NewAlbumButton } from "~/features/albums/components/NewAlbumButton";
import { useTRPC } from "~/platform/trpc-client";

export function AlbumsPage() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.albums.list.queryOptions());
  return (
    <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-8 px-4 py-6 pb-16 md:px-6">
      <PageHeader
        title="Albums"
        description="Your albums, and the ones your workspace shares."
        actions={<NewAlbumButton />}
      />
      {data.own.length === 0 ? (
        <div className="rounded-panel border-line-strong text-fg-muted flex flex-col items-center gap-2 border border-dashed px-6 py-16 text-center">
          <Library className="text-fg-subtle size-8" />
          <p>
            No albums yet. Select photos on the timeline and pick Add to album,
            or make an empty one.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-6">
          {data.own.map((album) => (
            <AlbumTile key={album.id} album={album} />
          ))}
        </div>
      )}
      {data.shared.length ? (
        <section className="flex flex-col gap-4">
          <h2 className="font-display text-lg font-medium tracking-tight">
            Shared with you
          </h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-6">
            {data.shared.map((album) => (
              <AlbumTile key={album.id} album={album} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
