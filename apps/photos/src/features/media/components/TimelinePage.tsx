import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { EmptyLibrary } from "~/features/media/components/EmptyLibrary";
import { LibraryActions } from "~/features/media/components/LibraryActions";
import { MediaBrowser } from "~/features/media/components/MediaBrowser";
import { countLabel } from "~/features/media/count-label";
import { MemoriesStrip } from "~/features/memories/components/MemoriesStrip";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/");

export function TimelinePage() {
  const trpc = useTRPC();
  const { today } = route.useLoaderData();
  const { data: items } = useSuspenseQuery(trpc.media.timeline.queryOptions());
  const { data: memories } = useSuspenseQuery(
    trpc.media.memories.queryOptions({ today }),
  );
  return (
    <MediaBrowser
      items={items}
      layout="days"
      today={today}
      header={<PageHeader title="Photos" description={countLabel(items)} />}
      above={<MemoriesStrip memories={memories} />}
      empty={<EmptyLibrary />}
      selectionActions={(selection) => (
        <LibraryActions selection={selection} items={items} />
      )}
    />
  );
}
