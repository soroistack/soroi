import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod/v4";
import { ChannelPage } from "~/features/channels/components/ChannelPage";
import { messagesQuery } from "~/features/messages/messages-query";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

const search = z.object({ thread: z.uuid().optional().catch(undefined) });

export const Route = createFileRoute("/_app/c/$channelId")({
  validateSearch: search,
  loaderDeps: ({ search }) => ({ thread: search.thread }),
  loader: async ({ context, params, deps }) => {
    const { queryClient, trpc } = context;
    if (!z.uuid().safeParse(params.channelId).success) throw notFound();
    const [channel, members] = await Promise.all([
      notFoundOnMissing(
        queryClient.ensureQueryData(
          trpc.channels.get.queryOptions({ channelId: params.channelId }),
        ),
      ),
      queryClient.ensureQueryData(trpc.members.list.queryOptions()),
      queryClient.ensureInfiniteQueryData(
        messagesQuery(trpc, params.channelId),
      ),
      notFoundOnMissing(
        queryClient.ensureQueryData(
          trpc.bridges.places.queryOptions({ channelId: params.channelId }),
        ),
      ),
      deps.thread
        ? notFoundOnMissing(
            queryClient.ensureQueryData(
              trpc.messages.thread.queryOptions({ rootId: deps.thread }),
            ),
          )
        : null,
    ]);
    const nameOf = (id: string) => {
      const member = members.find((item) => item.userId === id);
      return member ? member.name.trim() || member.email : "Former member";
    };
    return {
      title:
        channel.kind === "direct"
          ? channel.people.map(nameOf).join(", ")
          : `#${channel.name}`,
    };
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
