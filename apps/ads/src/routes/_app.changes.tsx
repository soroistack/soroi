import { createFileRoute } from "@tanstack/react-router";
import { ChangesPage } from "~/features/changes/components/ChangesPage";

export const Route = createFileRoute("/_app/changes")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.changes.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.changes.waiting.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.budget.month.queryOptions(),
      ),
    ]),
  head: () => ({ meta: [{ title: "Changes · Soroi Ads" }] }),
  component: ChangesPage,
});
