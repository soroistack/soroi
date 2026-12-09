import { createFileRoute } from "@tanstack/react-router";
import { BucketsPage } from "~/features/buckets/components/BucketsPage";
import { pageTitle } from "~/features/i18n/page-title";

export const Route = createFileRoute("/_app/buckets")({
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.buckets") }],
  }),
  loader: async ({ context }) => {
    const { queryClient, trpc } = context;
    const access = await queryClient.ensureQueryData(
      trpc.buckets.access.queryOptions(),
    );
    if (access.allowed) {
      await queryClient.ensureQueryData(trpc.buckets.list.queryOptions());
    }
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <BucketsPage />
    </main>
  );
}
