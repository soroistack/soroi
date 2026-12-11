import { createFileRoute } from "@tanstack/react-router";
import { InboxEmpty } from "~/features/conversations/components/InboxEmpty";

export const Route = createFileRoute("/_app/inbox/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(context.trpc.inbox.get.queryOptions()),
  component: InboxEmpty,
});
