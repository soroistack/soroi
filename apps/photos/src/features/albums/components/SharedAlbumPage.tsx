import { appLogos } from "@soroi/suite";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { MediaBrowser } from "~/features/media/components/MediaBrowser";
import { countLabel } from "~/features/media/count-label";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/s/$token");

// What anyone with a public album link sees: the photos and who shared them. No sign-in, no changes.
export function SharedAlbumPage() {
  const trpc = useTRPC();
  const { token } = route.useParams();
  const { today } = route.useLoaderData();
  const { data: album } = useSuspenseQuery(
    trpc.albums.shared.queryOptions({ token }),
  );
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-line flex h-14 items-center gap-2.5 border-b px-4 md:px-6">
        <img src={appLogos.photos} alt="" className="size-6 rounded-md" />
        <span className="font-display text-sm font-medium">Soroi Photos</span>
      </header>
      <MediaBrowser
        items={album.items}
        layout="flat"
        today={today}
        shareToken={token}
        header={
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-title font-medium tracking-tight">
              {album.title}
            </h1>
            <p className="text-fg-muted">
              {[
                countLabel(album.items),
                album.ownerName ? `Shared by ${album.ownerName}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        }
        empty={
          <p className="text-fg-muted py-16 text-center">
            This album is empty.
          </p>
        }
      />
    </div>
  );
}
