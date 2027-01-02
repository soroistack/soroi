import { createFileRoute } from "@tanstack/react-router";
import { NewslettersPage } from "~/features/newsletters/components/NewslettersPage";

export const Route = createFileRoute("/_app/newsletters/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.newsletters.list.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Soroi Newsletters" }] }),
  component: NewslettersPage,
});
