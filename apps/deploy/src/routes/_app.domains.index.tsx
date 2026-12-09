import { createFileRoute } from "@tanstack/react-router";
import { DomainOverview } from "~/features/apps/components/DomainOverview";
import { pageTitle } from "~/features/i18n/page-title";

export const Route = createFileRoute("/_app/domains/")({
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.domains") }],
  }),
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(context.trpc.apps.list.queryOptions()),
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <DomainOverview />
    </main>
  );
}
