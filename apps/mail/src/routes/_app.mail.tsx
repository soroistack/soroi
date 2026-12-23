import { createFileRoute } from "@tanstack/react-router";
import { MailLayout } from "~/features/threads/components/MailLayout";
import { mailSearchSchema } from "~/features/threads/mail-search";

export const Route = createFileRoute("/_app/mail")({
  validateSearch: mailSearchSchema,
  loader: ({ context: { queryClient, trpc } }) =>
    Promise.all([
      queryClient.ensureQueryData(trpc.threads.labels.queryOptions()),
      queryClient.ensureQueryData(trpc.mailbox.setup.queryOptions()),
    ]),
  head: () => ({ meta: [{ title: "Soroi Mail" }] }),
  component: MailLayout,
});
