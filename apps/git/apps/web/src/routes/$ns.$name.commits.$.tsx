import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { CommitsPage } from "~/features/browse/components/CommitsPage";
import { segmentsOf } from "~/features/browse/repo-section";
import { orNotFound } from "~/platform/not-found";

export const Route = createFileRoute("/$ns/$name/commits/$")({
  validateSearch: z.object({
    page: z.coerce.number().int().min(1).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => ({ page: search.page ?? 1 }),
  loader: async ({ context, params, deps }) => {
    const input = {
      ns: params.ns,
      name: params.name,
      segments: segmentsOf(params._splat),
      page: deps.page,
    };
    const commits = await orNotFound(
      context.queryClient.ensureQueryData(
        context.trpc.browse.commits.queryOptions(input),
      ),
    );
    return { ref: commits.ref };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const params = Route.useParams();
  const { page } = Route.useSearch();
  return (
    <CommitsPage
      ns={params.ns}
      name={params.name}
      segments={segmentsOf(params._splat)}
      page={page ?? 1}
    />
  );
}
