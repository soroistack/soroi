import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import { LibraryActions } from "~/features/media/components/LibraryActions";
import { MediaBrowser } from "~/features/media/components/MediaBrowser";
import { countLabel } from "~/features/media/count-label";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/favorites");

export function FavoritesPage() {
  const trpc = useTRPC();
  const { today } = route.useLoaderData();
  const { data: items } = useSuspenseQuery(trpc.media.favorites.queryOptions());
  return (
    <MediaBrowser
      items={items}
      layout="days"
      today={today}
      header={
        <PageHeader
          title="Favorites"
          description={items.length ? countLabel(items) : undefined}
        />
      }
      empty={
        <div className="text-fg-muted flex flex-col items-center gap-2 py-20 text-center">
          <Heart className="text-fg-subtle size-8" />
          <p>Press F in a photo, or the heart, to keep it here.</p>
        </div>
      }
      selectionActions={(selection) => (
        <LibraryActions selection={selection} items={items} />
      )}
    />
  );
}
