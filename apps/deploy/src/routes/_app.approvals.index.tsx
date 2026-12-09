import { createFileRoute } from "@tanstack/react-router";
import { ApprovalList } from "~/features/approvals/components/ApprovalList";
import { pageTitle } from "~/features/i18n/page-title";

export const Route = createFileRoute("/_app/approvals/")({
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.approvals") }],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.operations.listPending.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.mcp.agentNames.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col px-4 py-10 sm:px-8">
      <ApprovalList />
    </main>
  );
}
