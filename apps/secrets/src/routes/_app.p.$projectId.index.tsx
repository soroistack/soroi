import { createFileRoute } from "@tanstack/react-router";
import { SecretsPage } from "~/features/secrets/components/SecretsPage";

export const Route = createFileRoute("/_app/p/$projectId/")({
  loader: async ({ context, params }) => {
    const { projectId } = params;
    const people = await context.queryClient.ensureQueryData(
      context.trpc.access.people.queryOptions({ projectId }),
    );
    if (!people.hasAccess) return;
    if (people.project.keyVersion !== null) {
      await Promise.all([
        context.queryClient.ensureQueryData(
          context.trpc.e2e.account.get.queryOptions(),
        ),
        context.queryClient.ensureQueryData(
          context.trpc.e2e.sync.pull.queryOptions({}),
        ),
      ]);
      return;
    }
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.secrets.list.queryOptions({ projectId }),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.shares.list.queryOptions({ projectId }),
      ),
    ]);
  },
  component: SecretsPage,
});
