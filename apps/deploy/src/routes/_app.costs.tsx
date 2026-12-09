import { createFileRoute } from "@tanstack/react-router";
import { CostsPage } from "~/features/costs/components/CostsPage";
import { pageTitle } from "~/features/i18n/page-title";

export const Route = createFileRoute("/_app/costs")({
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.costs") }],
  }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.costs.overview.queryOptions(),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <CostsPage />
    </main>
  );
}
