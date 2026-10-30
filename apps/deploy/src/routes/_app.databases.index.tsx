import { createFileRoute } from "@tanstack/react-router";
import { DatabaseList } from "~/features/databases/components/DatabaseList";

export const Route = createFileRoute("/_app/databases/")({
  head: () => ({ meta: [{ title: "Databases · Orbit" }] }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.databases.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.appDatabases.list.queryOptions(),
      ),
      // Sizes and prices for the create dialog. They come from Hetzner and may be unavailable.
      context.queryClient
        .ensureQueryData(context.trpc.databases.options.queryOptions())
        .catch(() => undefined),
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
