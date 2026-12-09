import { createFileRoute } from "@tanstack/react-router";
import { DatabaseList } from "~/features/databases/components/DatabaseList";
import { pageTitle } from "~/features/i18n/page-title";

export const Route = createFileRoute("/_app/databases/")({
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.databases") }],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.appDatabases.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.databases.list.queryOptions(),
      ),
      // The Add database menu lists the apps.
      context.queryClient.ensureQueryData(
        context.trpc.apps.list.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <DatabaseList />
    </main>
  );
}
