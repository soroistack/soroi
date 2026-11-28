import { createFileRoute } from "@tanstack/react-router";
import { ChangeDetailPage } from "~/features/translations/components/ChangeDetailPage";

export const Route = createFileRoute("/_app/p/$project/changes/$number")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(
      context.trpc.translations.change.queryOptions({
        project: params.project,
        number: Number(params.number),
      }),
    ),
  component: ChangeDetailPage,
});
