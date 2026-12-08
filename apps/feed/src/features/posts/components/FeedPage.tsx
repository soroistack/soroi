import {
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { GroupRail } from "~/features/groups/components/GroupRail";
import { GroupTabs } from "~/features/groups/components/GroupTabs";
import { Composer } from "~/features/posts/components/Composer";
import { feedQuery } from "~/features/posts/components/feed-query";
import { PostList } from "~/features/posts/components/PostList";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/");

export function FeedPage() {
  const trpc = useTRPC();
  const { group: filter = null } = route.useSearch();
  const { data: groups } = useSuspenseQuery(trpc.groups.list.queryOptions());
  // New posts from friends show up without a reload.
  const feed = useSuspenseInfiniteQuery({
    ...feedQuery(trpc, filter),
    refetchInterval: 20_000,
  });
  const current = groups.find((group) => group.id === filter) ?? null;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-5xl gap-8 px-4 py-6 sm:px-6 sm:py-10">
        <GroupRail groups={groups} current={filter} />
        <div className="flex min-w-0 flex-1 flex-col gap-4 lg:max-w-2xl">
          <GroupTabs groups={groups} current={filter} />
          {current ? (
            <h1 className="font-display px-1 text-xl font-medium tracking-tight">
              {current.name}
            </h1>
          ) : null}
          <Composer key={filter ?? "all"} groups={groups} filter={filter} />
          <PostList
            pages={feed.data.pages}
            hasNextPage={feed.hasNextPage}
            isFetchingNextPage={feed.isFetchingNextPage}
            fetchNextPage={feed.fetchNextPage}
            filtered={current !== null}
          />
        </div>
      </div>
    </div>
  );
}
