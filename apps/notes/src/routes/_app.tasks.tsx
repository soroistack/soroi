import { createFileRoute } from "@tanstack/react-router";
import { TasksPage } from "~/features/tasks/components/TasksPage";

export const Route = createFileRoute("/_app/tasks")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.pages.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.tasks.settings.queryOptions(),
      ),
    ]),
  head: () => ({ meta: [{ title: "Tasks · Soroi Notes" }] }),
  component: TasksPage,
});
