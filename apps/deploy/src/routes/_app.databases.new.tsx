import { createFileRoute } from "@tanstack/react-router";
import { CreateDatabaseForm } from "~/features/databases/components/CreateDatabaseForm";
import { pageTitle } from "~/features/i18n/page-title";

export const Route = createFileRoute("/_app/databases/new")({
  head: () => ({ meta: [{ title: pageTitle("pageTitles.createDatabase") }] }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.databases.list.queryOptions(),
      ),
      // Sizes and prices may be unavailable. The form shows a notice then.
      context.queryClient
        .ensureQueryData(context.trpc.databases.options.queryOptions())
        .catch(() => undefined),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <CreateDatabaseForm />
    </main>
  );
}
