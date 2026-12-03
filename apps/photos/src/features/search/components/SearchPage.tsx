import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { LibraryActions } from "~/features/media/components/LibraryActions";
import { MediaBrowser } from "~/features/media/components/MediaBrowser";
import { countLabel } from "~/features/media/count-label";
import { AgentPrompt } from "~/features/search/components/AgentPrompt";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/search");

const EXAMPLES = [
  "beach",
  "dog",
  "2024",
  "videos",
  "summer",
  "food",
  "favorites",
];

export function SearchPage() {
  const trpc = useTRPC();
  const { q } = route.useSearch();
  const { today } = route.useLoaderData();
  const { data: items } = useSuspenseQuery(
    trpc.media.search.queryOptions({ q }),
  );
  const { data: stats } = useSuspenseQuery(
    trpc.media.labelStats.queryOptions(),
  );
  return (
    <MediaBrowser
      items={items}
      layout="days"
      today={today}
      header={
        <PageHeader
          title={q ? `“${q}”` : "Search"}
          description={
            q
              ? countLabel(items)
              : "Words, years, months, videos or favorites. Every word must match."
          }
        />
      }
      above={
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <Link
                key={example}
                to="/search"
                search={{ q: example }}
                className="border-line-strong hover:border-accent/50 hover:bg-raised rounded-full border px-3 py-1 text-sm"
              >
                {example}
              </Link>
            ))}
          </div>
          <AgentPrompt
            total={stats.total}
            labeled={stats.labeled}
            compact={items.length > 0}
          />
        </div>
      }
      empty={
        q ? (
          <p className="text-fg-muted py-12 text-center">
            Nothing matches {`“${q}”`}.
          </p>
        ) : null
      }
      selectionActions={(selection) => (
        <LibraryActions selection={selection} items={items} />
      )}
    />
  );
}
