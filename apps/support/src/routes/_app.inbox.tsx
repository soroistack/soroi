import { createFileRoute } from "@tanstack/react-router";
import { InboxLayout } from "~/features/conversations/components/InboxLayout";
import { inboxSearchSchema } from "~/features/conversations/inbox-search";

export const Route = createFileRoute("/_app/inbox")({
  validateSearch: inboxSearchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.conversations.list.queryOptions({
        status: deps.status,
        assignee: deps.assignee,
        query: deps.q,
      }),
    );
  },
  head: () => ({ meta: [{ title: "Inbox · Soroi Support" }] }),
  component: InboxLayout,
});
