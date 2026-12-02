import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { ChangeList } from "~/features/translations/components/ChangeList";

export const Route = createFileRoute("/_app/p/$project/changes/")({
  validateSearch: z.object({ before: z.number().int().optional() }),
  loaderDeps: ({ search }) => ({ before: search.before }),
  loader: ({ context, params, deps }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.translations.changes.queryOptions({
          project: params.project,
          beforeNumber: deps.before,
        }),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.branches.list.queryOptions({ project: params.project }),
      ),
    ]),
  component: ChangeList,
});
