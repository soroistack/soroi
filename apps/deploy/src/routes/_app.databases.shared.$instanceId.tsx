import { createFileRoute } from "@tanstack/react-router";
import { SharedPostgresDetail } from "~/features/app-databases/components/SharedPostgresDetail";
import { pageTitle } from "~/features/i18n/page-title";
import { notFoundOnMissing } from "~/platform/route-errors";

export const Route = createFileRoute("/_app/databases/shared/$instanceId")({
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.sharedPostgres") }],
  }),
  loader: async ({ context, params }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.appDatabases.get.queryOptions({ id: params.instanceId }),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.offsiteBackups.forInstance.queryOptions({
          instanceId: params.instanceId,
        }),
      ),
    ]).catch(notFoundOnMissing);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { instanceId } = Route.useParams();
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <SharedPostgresDetail instanceId={instanceId} />
    </main>
  );
}
