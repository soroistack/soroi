import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod/v4";
import { ComposePage } from "~/features/compose/components/ComposePage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/mail/$box/drafts/$draftId")({
  loader: async ({ context: { queryClient, trpc }, params }) => {
    if (!z.uuid().safeParse(params.draftId).success) throw notFound();
    await notFoundOnMissing(
      queryClient.ensureQueryData(
        trpc.drafts.get.queryOptions({
          box: Number(params.box),
          id: params.draftId,
        }),
      ),
    );
  },
  head: () => ({ meta: [{ title: "New mail · Soroi Mail" }] }),
  component: ComposePage,
});
