import { createFileRoute } from "@tanstack/react-router";
import { DomainOverview } from "~/features/apps/components/DomainOverview";

export const Route = createFileRoute("/_app/domains/")({
  head: () => ({ meta: [{ title: "Domains · Soroi Deploy" }] }),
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
