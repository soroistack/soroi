import { createFileRoute } from "@tanstack/react-router";
import { QuestionsPage } from "~/features/questions/components/QuestionsPage";

type Search = { status?: "resolved" };

export const Route = createFileRoute("/_app/questions/")({
  validateSearch: (search: Record<string, unknown>): Search =>
    search.status === "resolved" ? { status: "resolved" } : {},
  loaderDeps: ({ search }) => ({
    status: search.status ?? ("open" as const),
  }),
  loader: ({ context, deps }) =>
    context.queryClient.ensureQueryData(
      context.trpc.questions.list.queryOptions({ status: deps.status }),
    ),
  head: () => ({ meta: [{ title: "Questions · Soroi Time" }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const { status } = Route.useSearch();
  return <QuestionsPage status={status ?? "open"} />;
}
