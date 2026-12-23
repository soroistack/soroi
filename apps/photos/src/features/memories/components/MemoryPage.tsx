import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { format } from "date-fns";
import { LibraryActions } from "~/features/media/components/LibraryActions";
import { MediaBrowser } from "~/features/media/components/MediaBrowser";
import { wallDate, yearsAgoLabel } from "~/features/media/dates";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/memories/$day");

export function MemoryPage() {
  const trpc = useTRPC();
  const { day } = route.useParams();
  const { today } = route.useLoaderData();
  const { data: items } = useSuspenseQuery(
    trpc.media.day.queryOptions({ day }),
  );
  const years = Number(today.slice(0, 4)) - Number(day.slice(0, 4));
  return (
    <MediaBrowser
      items={items}
      layout="flat"
      today={today}
      header={
        <PageHeader
          title={
            years > 0 && today.slice(5) === day.slice(5)
              ? yearsAgoLabel(years)
              : format(wallDate(`${day} 00:00:00`), "d MMMM yyyy")
          }
          description={`${format(wallDate(`${day} 00:00:00`), "EEEE, d MMMM yyyy")} · ${items.length} ${items.length === 1 ? "photo" : "photos"}`}
        />
      }
      empty={<p className="text-fg-muted">Nothing from this day.</p>}
      selectionActions={(selection) => (
        <LibraryActions selection={selection} items={items} />
      )}
    />
  );
}
