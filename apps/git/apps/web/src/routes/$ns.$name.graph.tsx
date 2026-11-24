import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { GraphPage } from "~/features/browse/components/GraphPage";
import { orNotFound } from "~/platform/not-found";

export const Route = createFileRoute("/$ns/$name/graph")({
  validateSearch: z.object({
    branch: z.string().optional().catch(undefined),
    page: z.coerce.number().int().min(1).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => ({
    branch: search.branch ?? "",
    page: search.page ?? 1,
  }),
  loader: async ({ context, params, deps }) => {
    await orNotFound(
      context.queryClient.ensureQueryData(
        context.trpc.browse.graph.queryOptions({ ...params, ...deps }),
      ),
    );
    return { ref: deps.branch };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const params = Route.useParams();
  const { branch, page } = Route.useSearch();
  return (
    <GraphPage
      ns={params.ns}
      name={params.name}
      branch={branch ?? ""}
      page={page ?? 1}
    />
  );
}
