import type { ThreadView } from "~/features/threads/server/service";
import { useEffect } from "react";
import { Button } from "@soroi/ui";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { SearchBox } from "~/features/shell/components/SearchBox";
import { focusOnOpen } from "~/features/shell/look";
import { HintBar } from "~/features/shortcuts/components/HintBar";
import { useKeys } from "~/features/shortcuts/use-keys";
import { useRowKeys } from "~/features/shortcuts/use-row-keys";
import { EmptyList } from "~/features/threads/components/EmptyList";
import { FolderTabs } from "~/features/threads/components/FolderTabs";
import { ThreadActions } from "~/features/threads/components/ThreadActions";
import { ThreadRow } from "~/features/threads/components/ThreadRow";
import { useChangeThreads } from "~/features/threads/components/use-change-threads";
import { useThreads } from "~/features/threads/components/use-threads";

// The next page loads while this many rows are left below.
const AHEAD = 10;

export function ThreadList() {
  const navigate = useNavigate();
  const router = useRouter();
  const { box, search, list, threads, picked, setPicked, ...state } =
    useThreads();
  const { change } = useChangeThreads();
  const ids = threads.map((item) => item.id);
  const cursor =
    state.cursor && ids.includes(state.cursor)
      ? state.cursor
      : (ids[0] ?? null);
  const at = cursor ? ids.indexOf(cursor) : -1;
  const chosen = threads.filter((item) => picked.has(item.id));
  const route = (threadId: string) => ({
    to: "/mail/$box/$threadId" as const,
    params: { box: String(box), threadId },
    search,
  });

  const setCursor = (id: string) => {
    state.setCursor(id);
    // The mail is here before Enter opens it.
    void router.preloadRoute(route(id));
    if (ids.indexOf(id) > ids.length - AHEAD && list.hasNextPage)
      if (!list.isFetchingNextPage) void list.fetchNextPage();
  };
  const toggle = (id: string, next = cursor) => {
    const now = new Set(picked);
    if (!now.delete(id)) now.add(id);
    setPicked(now, next);
  };
  useRowKeys(ids, cursor, setCursor);
  useKeys({
    open: () => {
      if (!cursor) return;
      state.setCursor(cursor);
      void navigate(route(cursor));
    },
    select: () => cursor && toggle(cursor),
    selectDown: () => {
      if (!cursor) return;
      const next = ids[at + 1] ?? cursor;
      setPicked(new Set([...picked, cursor, next]), next);
    },
    selectAll: () => setPicked(new Set(ids)),
    back: () => {
      if (picked.size > 0) setPicked(new Set());
      else if (search.q || search.label || search.folder)
        void navigate({ to: "/mail/$box", params: { box: String(box) } });
    },
  });
  useEffect(() => {
    if (cursor)
      document
        .getElementById(`row-${cursor}`)
        ?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  const onMoved = (place: ThreadView["place"] | "gone") => {
    const inFolder = !search.q && !search.label && search.folder !== "sent";
    if (!inFolder && place !== "trash" && place !== "gone")
      return setPicked(new Set());
    const going = new Set(picked.size > 0 ? picked : [cursor]);
    const next =
      ids.slice(at).find((id) => !going.has(id)) ??
      ids.slice(0, at).findLast((id) => !going.has(id));
    setPicked(new Set(), next ?? null);
  };
  const acted = chosen.length > 0 ? chosen : threads.slice(at, at + 1);

  return (
    <>
      <h1 className="sr-only">Mail</h1>
      <div className="mx-auto flex min-h-12 w-full max-w-6xl shrink-0 flex-wrap items-center gap-x-2 px-3 py-2 sm:px-6">
        {chosen.length > 0 ? (
          <span className="px-3 text-sm font-medium">
            {chosen.length} picked
          </span>
        ) : (
          <FolderTabs />
        )}
        <ThreadActions
          threads={acted}
          onMoved={onMoved}
          keysOnly={chosen.length === 0}
        />
        <SearchBox className="mt-2 w-full lg:hidden" />
      </div>
      <div
        data-page
        ref={focusOnOpen}
        tabIndex={-1}
        className="min-h-0 flex-1 overflow-y-auto outline-none"
      >
        <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col px-1 pb-4 sm:px-6">
          {threads.length > 0 ? (
            <ul className="flex flex-col">
              {threads.map((item) => (
                <ThreadRow
                  key={item.id}
                  item={item}
                  active={item.id === cursor}
                  picked={picked.has(item.id)}
                  sent={search.folder === "sent"}
                  onPick={() => toggle(item.id, item.id)}
                  onOpen={() => state.setCursor(item.id)}
                  onMove={(place) => {
                    const index = ids.indexOf(item.id);
                    if (item.id === cursor)
                      state.setCursor(ids[index + 1] ?? ids[index - 1] ?? null);
                    change(box, [item], { place });
                  }}
                />
              ))}
            </ul>
          ) : (
            <EmptyList older={list.hasNextPage} />
          )}
          {list.hasNextPage ? (
            <Button
              size="sm"
              variant="ghost"
              className="mt-3 self-center"
              loading={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              {search.q ? "Search older mail" : "Show older"}
            </Button>
          ) : null}
        </div>
      </div>
      <HintBar
        ids={
          chosen.length > 0
            ? ["archive", "trash", "toggleUnread", "label", "back"]
            : ["down", "up", "open", "archive", "select", "palette", "help"]
        }
      />
    </>
  );
}
