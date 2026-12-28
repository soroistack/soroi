import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod/v4";
import { ThreadPage } from "~/features/threads/components/ThreadPage";
import { listOptions } from "~/features/threads/list-options";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/mail/$box/$threadId")({
  loaderDeps: ({ search }) => search,
  loader: async ({ context: { queryClient, trpc }, params, deps, preload }) => {
    if (!z.uuid().safeParse(params.threadId).success) throw notFound();
    const box = Number(params.box);
    const [found, list] = await Promise.all([
      notFoundOnMissing(
        queryClient.ensureQueryData(
          trpc.threads.get.queryOptions({ box, id: params.threadId }),
        ),
      ),
      queryClient.ensureInfiniteQueryData(listOptions(trpc, box, deps)),
      queryClient.ensureQueryData(trpc.drafts.list.queryOptions({ box })),
    ]);
    // The next and the previous mail are here before the person asks for them.
    if (!preload) {
      const threads = list.pages.flatMap((page) => page.threads);
      const at = threads.findIndex((item) => item.id === params.threadId);
      for (const near of [threads[at + 1], threads[at - 1]])
        if (at >= 0 && near)
          void queryClient.prefetchQuery(
            trpc.threads.get.queryOptions({ box, id: near.id }),
          );
    }
    return { subject: found.thread.subject };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.subject || "No subject"} · Soroi Mail` }],
  }),
  component: ThreadPage,
});
