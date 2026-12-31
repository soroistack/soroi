import { createFileRoute } from "@tanstack/react-router";
import { DraftList } from "~/features/compose/components/DraftList";

export const Route = createFileRoute("/_app/mail/$box/drafts/")({
  loader: ({ context: { queryClient, trpc }, params }) =>
    queryClient.ensureQueryData(
      trpc.drafts.list.queryOptions({ box: Number(params.box) }),
    ),
  head: () => ({ meta: [{ title: "Drafts · Soroi Mail" }] }),
  component: DraftList,
});
