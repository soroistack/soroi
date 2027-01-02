import { createFileRoute } from "@tanstack/react-router";
import { NewsletterPage } from "~/features/newsletters/components/NewsletterPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/newsletters/$newsletterId")({
  loader: async ({ context: { queryClient, trpc }, params }) => {
    const [newsletter] = await Promise.all([
      notFoundOnMissing(
        queryClient.ensureQueryData(
          trpc.newsletters.get.queryOptions({ id: params.newsletterId }),
        ),
      ),
      queryClient.ensureQueryData(trpc.settings.get.queryOptions()),
    ]);
    return { subject: newsletter.subject };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.subject || "Newsletter"} · Soroi Newsletters` },
    ],
  }),
  component: NewsletterPage,
});
