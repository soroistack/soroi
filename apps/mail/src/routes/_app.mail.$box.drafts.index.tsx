import { createFileRoute } from "@tanstack/react-router";
import { DraftList } from "~/features/compose/components/DraftList";
import { boxNumber } from "~/features/mailbox/box-name";

export const Route = createFileRoute("/_app/mail/$box/drafts/")({
  loader: ({ context: { queryClient, trpc }, params }) =>
    queryClient.ensureQueryData(
      trpc.drafts.list.queryOptions({ box: boxNumber(params.box) }),
    ),
  head: () => ({ meta: [{ title: "Drafts · Soroi Mail" }] }),
  component: DraftList,
});
