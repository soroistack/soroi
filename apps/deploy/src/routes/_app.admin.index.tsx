import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { AdminOverview } from "~/features/admin/components/AdminOverview";

export const Route = createFileRoute("/_app/admin/")({
  validateSearch: z.object({
    q: z.string().max(100).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => ({ q: search.q }),
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.admin.overview.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.admin.workspaceTable.queryOptions({ q: deps.q }),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { q } = Route.useSearch();
  return <AdminOverview q={q} />;
}
