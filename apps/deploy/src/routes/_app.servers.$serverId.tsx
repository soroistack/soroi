import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { ServerDetail } from "~/features/servers/components/ServerDetail";

export const Route = createFileRoute("/_app/servers/$serverId")({
  head: () => ({ meta: [{ title: "Server · Orbit" }] }),
  // The plan whose progress the page shows, e.g. right after a launch.
  validateSearch: z.object({
    plan: z.uuid().optional().catch(undefined),
  }),
  loader: async ({ context, params }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.servers.get.queryOptions({ id: params.serverId }),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { serverId } = Route.useParams();
  const { plan } = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <ServerDetail
        serverId={serverId}
        planId={plan ?? null}
        onPlanChange={(next) =>
          void navigate({
            search: { plan: next ?? undefined },
            replace: true,
          })
        }
      />
    </main>
  );
}
