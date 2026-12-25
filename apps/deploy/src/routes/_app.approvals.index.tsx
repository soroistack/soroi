import { createFileRoute } from "@tanstack/react-router";
import { HISTORY_PAGE_SIZE } from "~/features/approvals/approvals";
import { ApprovalList } from "~/features/approvals/components/ApprovalList";

export const Route = createFileRoute("/_app/approvals/")({
  head: () => ({ meta: [{ title: "Approvals · Soroi Deploy" }] }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.operations.listPending.queryOptions(),
      ),
      context.queryClient.ensureInfiniteQueryData(
        context.trpc.operations.history.infiniteQueryOptions(
          { limit: HISTORY_PAGE_SIZE },
          { getNextPageParam: (page) => page.nextCursor },
        ),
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
