import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { MrListPage } from "~/features/merge-requests/components/MrListPage";
import { orNotFound } from "~/platform/not-found";

export const Route = createFileRoute("/$ns/$name/merge_requests/")({
  validateSearch: z.object({
    state: z
      .enum(["open", "merged", "closed", "all"])
      .optional()
      .catch(undefined),
  }),
  loaderDeps: ({ search }) => ({ state: search.state ?? "open" }),
  loader: async ({ context, params, deps }) => {
    await orNotFound(
      context.queryClient.ensureQueryData(
        context.trpc.mergeRequests.list.queryOptions({
          ns: params.ns,
          name: params.name,
          state: deps.state,
        }),
      ),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  const params = Route.useParams();
  const { state } = Route.useSearch();
  return (
    <MrListPage ns={params.ns} name={params.name} state={state ?? "open"} />
  );
}
