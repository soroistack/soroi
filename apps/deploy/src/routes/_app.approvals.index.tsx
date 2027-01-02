import { createFileRoute } from "@tanstack/react-router";
import {
  approvalSearch,
  HISTORY_PAGE_SIZE,
} from "~/features/approvals/approvals";
import { ApprovalList } from "~/features/approvals/components/ApprovalList";

export const Route = createFileRoute("/_app/approvals/")({
  head: () => ({ meta: [{ title: "Approvals · Soroi Deploy" }] }),
  validateSearch: approvalSearch,
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.fetchQuery(
        context.trpc.operations.listPending.queryOptions(undefined, {
          staleTime: 0,
        }),
      ),
      context.queryClient.fetchInfiniteQuery(
        context.trpc.operations.history.infiniteQueryOptions(
          { limit: HISTORY_PAGE_SIZE },
          { getNextPageParam: (page) => page.nextCursor, staleTime: 0 },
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
