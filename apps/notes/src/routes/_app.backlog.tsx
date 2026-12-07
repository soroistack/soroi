import { createFileRoute } from "@tanstack/react-router";
import { BacklogPage } from "~/features/tasks/components/BacklogPage";

export const Route = createFileRoute("/_app/backlog")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.pages.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.tasks.settings.queryOptions(),
      ),
    ]),
  head: () => ({ meta: [{ title: "Backlog · Soroi Notes" }] }),
  component: BacklogPage,
});
