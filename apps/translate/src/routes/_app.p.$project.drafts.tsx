import { createFileRoute } from "@tanstack/react-router";
import { DraftsPage } from "~/features/translations/components/DraftsPage";

export const Route = createFileRoute("/_app/p/$project/drafts")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(
      context.trpc.translations.drafts.queryOptions({
        project: params.project,
      }),
    ),
  component: DraftsPage,
});
