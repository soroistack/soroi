import { createFileRoute } from "@tanstack/react-router";
import { DraftList } from "~/features/compose/components/DraftList";

export const Route = createFileRoute("/_app/mail/drafts/")({
  loader: ({ context: { queryClient, trpc } }) =>
    queryClient.ensureQueryData(trpc.drafts.list.queryOptions()),
  head: () => ({ meta: [{ title: "Drafts · Soroi Mail" }] }),
  component: DraftList,
});
