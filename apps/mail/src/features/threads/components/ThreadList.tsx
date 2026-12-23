import { Button } from "@soroi/ui";
import {
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useParams, useSearch } from "@tanstack/react-router";
import { NewMailButton } from "~/features/compose/components/NewMailButton";
import { FolderSelect } from "~/features/threads/components/FolderSelect";
import { SearchBox } from "~/features/threads/components/SearchBox";
import { ThreadRow } from "~/features/threads/components/ThreadRow";
import { folderOptions, searchOptions } from "~/features/threads/list-options";
import { useTRPC } from "~/platform/trpc-client";

const EMPTY = {
  inbox: "Nothing here. All read and put away.",
  sent: "You have sent nothing yet.",
  archive: "The archive is empty.",
  trash: "The trash is empty.",
};

export function ThreadList() {
  const trpc = useTRPC();
  const search = useSearch({ from: "/_app/mail" });
  const { threadId } = useParams({ strict: false });
  const { data: counts } = useSuspenseQuery(trpc.threads.counts.queryOptions());
  const list = useSuspenseInfiniteQuery(
    search.q
      ? (searchOptions(trpc, search.q) as never as ReturnType<
          typeof folderOptions
        >)
      : folderOptions(trpc, search),
  );
  // A thread moves up while the pages load, so it can come twice.
  const threads = [
    ...new Map(
      list.data.pages.flatMap((page) =>
        page.threads.map((item) => [item.id, item]),
      ),
    ).values(),
  ];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-2 px-3 pt-4 pb-2">
        <div className="flex items-center justify-between gap-2 lg:hidden">
          <FolderSelect />
          <NewMailButton size="sm" />
        </div>
        <SearchBox key={search.q ?? ""} />
      </div>
      <ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-4">
        {threads.map((item) => (
          <li key={item.id}>
            <ThreadRow
              item={item}
              active={item.id === threadId}
              sent={search.folder === "sent"}
            />
          </li>
        ))}
        {threads.length === 0 ? (
          <li className="text-fg-subtle px-3 py-8 text-center text-sm">
            {search.q
              ? list.hasNextPage
                ? "Nothing in your newer mail."
                : "No mail matches."
              : search.label
                ? "No mail has this label."
                : counts.messages === 0
                  ? "No mail yet."
                  : EMPTY[search.folder ?? "inbox"]}
            {counts.messages === 0 && !search.q ? (
              <Link
                to="/settings"
                className="text-accent hover:text-fg mt-2 block underline underline-offset-2 transition-colors md:hidden"
              >
                Bring your Gmail here
              </Link>
            ) : null}
          </li>
        ) : null}
        {list.hasNextPage ? (
          <li className="flex justify-center py-3">
            <Button
              size="sm"
              variant="ghost"
              loading={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              {search.q ? "Search older mail" : "Show older"}
            </Button>
          </li>
        ) : null}
      </ul>
    </div>
  );
}
