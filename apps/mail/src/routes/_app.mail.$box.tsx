import { createFileRoute, notFound } from "@tanstack/react-router";
import { addressTabs } from "~/features/mailbox/address-tabs";
import { boxName } from "~/features/mailbox/box-name";
import { MailLayout } from "~/features/threads/components/MailLayout";
import { mailSearchSchema } from "~/features/threads/mail-search";

export const Route = createFileRoute("/_app/mail/$box")({
  validateSearch: mailSearchSchema,
  loader: async ({ context: { queryClient, trpc }, params }) => {
    const tabs = addressTabs(
      await queryClient.ensureQueryData(trpc.mailbox.list.queryOptions()),
    );
    const open = tabs.find((item) => boxName(item.box) === params.box);
    if (!open) throw notFound();
    const { box } = open;
    await Promise.all([
      queryClient.ensureQueryData(trpc.threads.counts.queryOptions({ box })),
      queryClient.ensureQueryData(trpc.threads.labels.queryOptions({ box })),
    ]);
    return { name: open.name };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.name ?? "Mail"} · Soroi Mail` }],
  }),
  component: MailLayout,
});
