import { createFileRoute, notFound } from "@tanstack/react-router";
import { MailLayout } from "~/features/threads/components/MailLayout";
import { mailSearchSchema } from "~/features/threads/mail-search";

export const Route = createFileRoute("/_app/mail/$box")({
  validateSearch: mailSearchSchema,
  loader: async ({ context: { queryClient, trpc }, params }) => {
    const boxes = await queryClient.ensureQueryData(
      trpc.mailbox.list.queryOptions(),
    );
    const open = boxes.find((item) => String(item.box) === params.box);
    if (!open) throw notFound();
    const { box } = open;
    await Promise.all([
      queryClient.ensureQueryData(trpc.threads.counts.queryOptions({ box })),
      queryClient.ensureQueryData(trpc.threads.labels.queryOptions({ box })),
      queryClient.ensureQueryData(trpc.mailbox.setup.queryOptions({ box })),
    ]);
    return { address: open.address };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.address ?? "Mail"} · Soroi Mail` }],
  }),
  component: MailLayout,
});
