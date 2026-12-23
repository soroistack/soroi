import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod/v4";
import { ChannelPage } from "~/features/channels/components/ChannelPage";
import { messagesQuery } from "~/features/messages/messages-query";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

const search = z.object({ thread: z.uuid().optional().catch(undefined) });

export const Route = createFileRoute("/personal/$channelId")({
  validateSearch: search,
  loaderDeps: ({ search }) => ({ thread: search.thread }),
  loader: async ({ context, params: { channelId }, deps }) => {
    const { queryClient } = context;
    const trpc = context.trpc.personal;
    if (!z.uuid().safeParse(channelId).success) throw notFound();
    const [channel, people] = await Promise.all([
      notFoundOnMissing(
        queryClient.ensureQueryData(
          trpc.channels.get.queryOptions({ channelId }),
        ),
      ),
      queryClient.ensureQueryData(trpc.members.list.queryOptions()),
      notFoundOnMissing(
        queryClient.ensureInfiniteQueryData(messagesQuery(trpc, channelId)),
      ),
      deps.thread
        ? notFoundOnMissing(
            queryClient.ensureQueryData(
              trpc.messages.thread.queryOptions({ rootId: deps.thread }),
            ),
          )
        : null,
    ]);
    const other = people.find((item) => item.userId === channel.people[0]);
    return { title: channel.name ?? other?.name ?? "Personal chat" };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `${loaderData.title} · Soroi Chat` : "Soroi Chat" },
    ],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { channelId } = Route.useParams();
  const { thread } = Route.useSearch();
  return (
    <ChannelPage
      key={channelId}
      channelId={channelId}
      threadId={thread ?? null}
    />
  );
}
