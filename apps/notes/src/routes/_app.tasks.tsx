import { createFileRoute } from "@tanstack/react-router";
import { TasksPage } from "~/features/tasks/components/TasksPage";

export const Route = createFileRoute("/_app/tasks")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(context.trpc.pages.list.queryOptions()),
  head: () => ({ meta: [{ title: "Tasks · Soroi Notes" }] }),
  component: TasksPage,
});
