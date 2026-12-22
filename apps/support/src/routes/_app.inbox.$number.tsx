import { createFileRoute, notFound } from "@tanstack/react-router";
import { ConversationPage } from "~/features/conversations/components/ConversationPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/inbox/$number")({
  params: {
    parse: ({ number }) => ({ number: Number(number) }),
    stringify: ({ number }) => ({ number: String(number) }),
  },
  loader: async ({ context, params }) => {
    if (!Number.isInteger(params.number) || params.number < 1) throw notFound();
    const found = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.conversations.get.queryOptions({ number: params.number }),
      ),
    );
    return { subject: found.conversation.subject };
  },
  head: ({ loaderData, params }) => ({
    meta: [
      {
        title: `#${params.number} ${loaderData?.subject ?? ""} · Soroi Support`,
      },
    ],
  }),
  component: ConversationPage,
});
