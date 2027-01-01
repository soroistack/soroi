import { createFileRoute } from "@tanstack/react-router";
import { boxNumber } from "~/features/mailbox/box-name";
import { ThreadList } from "~/features/threads/components/ThreadList";
import { listOptions } from "~/features/threads/list-options";

export const Route = createFileRoute("/_app/mail/$box/")({
  loaderDeps: ({ search }) => search,
  loader: async ({ context: { queryClient, trpc }, params, deps }) => {
    const box = boxNumber(params.box);
    const list = await queryClient.ensureInfiniteQueryData(
      listOptions(trpc, box, deps),
    );
    const first = list.pages[0]?.threads[0];
    if (first)
      void queryClient.prefetchQuery(
        trpc.threads.get.queryOptions({ box, id: first.id }),
      );
  },
  component: ThreadList,
});
