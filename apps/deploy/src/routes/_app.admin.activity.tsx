import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod/v4";
import { AdminActivity } from "~/features/admin/components/AdminActivity";
import { AUDIT_ACTOR_TYPES, AUDIT_EVENT_TYPES } from "~/features/audit/audit";

export const Route = createFileRoute("/_app/admin/activity")({
  validateSearch: z.object({
    workspaceId: z.uuid().optional().catch(undefined),
    actorType: z.enum(AUDIT_ACTOR_TYPES).optional().catch(undefined),
    type: z.enum(AUDIT_EVENT_TYPES).optional().catch(undefined),
    cursor: z.uuid().optional().catch(undefined),
  }),
  beforeLoad: ({ context }) => {
    if (!context.operatorAccess.can["audit.view"]) throw notFound();
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.admin.activity.queryOptions({ ...deps, limit: 50 }),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  return <AdminActivity search={Route.useSearch()} />;
}
