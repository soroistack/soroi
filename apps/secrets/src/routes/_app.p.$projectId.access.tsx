import { createFileRoute } from "@tanstack/react-router";
import { AccessPage } from "~/features/access/components/AccessPage";

export const Route = createFileRoute("/_app/p/$projectId/access")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(
      context.trpc.access.people.queryOptions({ projectId: params.projectId }),
    ),
  component: AccessPage,
});
