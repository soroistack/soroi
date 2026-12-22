import { createFileRoute } from "@tanstack/react-router";
import { EmailPage } from "~/features/emails/components/EmailPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/emails/$emailId")({
  loader: ({ context, params }) =>
    notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.emails.get.queryOptions({ id: params.emailId }),
      ),
    ),
  head: () => ({ meta: [{ title: "E-mail · Soroi Send" }] }),
  component: EmailPage,
});
