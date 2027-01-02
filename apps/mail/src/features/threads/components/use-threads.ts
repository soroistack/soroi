import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { useBox } from "~/features/mailbox/components/use-box";
import { useListState } from "~/features/threads/components/list-state";
import { listOptions } from "~/features/threads/list-options";
import { useTRPC } from "~/platform/trpc-client";

export function useThreads() {
  const trpc = useTRPC();
  const box = useBox();
  const search = useSearch({ from: "/_app/mail/$box" });
  const list = useSuspenseInfiniteQuery(listOptions(trpc, box, search));
  const threads = [
    ...new Map(
      list.data.pages.flatMap((page) =>
        page.threads.map((item) => [item.id, item]),
      ),
    ).values(),
  ];
  const state = useListState(JSON.stringify([box, search]));
  return { box, search, list, threads, ...state };
}
