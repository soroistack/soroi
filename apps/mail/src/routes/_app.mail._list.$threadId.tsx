import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod/v4";
import { ThreadPage } from "~/features/threads/components/ThreadPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/mail/_list/$threadId")({
  loader: async ({ context: { queryClient, trpc }, params }) => {
    if (!z.uuid().safeParse(params.threadId).success) throw notFound();
    const [found] = await Promise.all([
      notFoundOnMissing(
        queryClient.ensureQueryData(
          trpc.threads.get.queryOptions({ id: params.threadId }),
        ),
      ),
      queryClient.ensureQueryData(trpc.drafts.list.queryOptions()),
    ]);
    return { subject: found.thread.subject };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.subject || "No subject"} · Soroi Mail` }],
  }),
  component: ThreadPage,
});
