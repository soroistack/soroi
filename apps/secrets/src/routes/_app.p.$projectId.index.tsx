import { createFileRoute } from "@tanstack/react-router";
import { ProjectVaultPage } from "~/features/items/components/ProjectVaultPage";

export const Route = createFileRoute("/_app/p/$projectId/")({
  loader: async ({ context, params }) => {
    const { projectId } = params;
    const people = await context.queryClient.ensureQueryData(
      context.trpc.access.people.queryOptions({ projectId }),
    );
    if (!people.hasAccess) return;
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.e2e.account.get.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.e2e.sync.pull.queryOptions({}),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.shares.list.queryOptions({ vaultId: projectId }),
      ),
    ]);
  },
  component: ProjectVaultPage,
});
