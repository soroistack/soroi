import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod/v4";
import { messagesQuery } from "~/features/messages/messages-query";
import { PersonalChat } from "~/features/personal/components/PersonalChat";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/personal/$channelId")({
  loader: async ({ context, params: { channelId } }) => {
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
  return <PersonalChat key={channelId} channelId={channelId} />;
}
