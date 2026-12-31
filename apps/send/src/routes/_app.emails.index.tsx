import { createFileRoute } from "@tanstack/react-router";
import { EmailsPage } from "~/features/emails/components/EmailsPage";
import { emailListOptions } from "~/features/emails/email-list";
import { emailSearchSchema } from "~/features/emails/email-search";

export const Route = createFileRoute("/_app/emails/")({
  validateSearch: emailSearchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    await context.queryClient.ensureInfiniteQueryData(
      emailListOptions(context.trpc, deps),
    );
  },
  head: () => ({ meta: [{ title: "E-mails · Soroi Send" }] }),
  component: EmailsPage,
});
