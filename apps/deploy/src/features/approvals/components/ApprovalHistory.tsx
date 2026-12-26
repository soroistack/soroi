import {
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from "@tanstack/react-query";
import {
  HISTORY_PAGE_SIZE,
  PENDING_REFETCH_MS,
} from "~/features/approvals/approvals";
import { ApprovalHistoryRow } from "~/features/approvals/components/ApprovalHistoryRow";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { GlassPanel } from "~/ui/GlassPanel";

export function ApprovalHistory() {
  const trpc = useTRPC();
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useSuspenseInfiniteQuery(
      trpc.operations.history.infiniteQueryOptions(
        { limit: HISTORY_PAGE_SIZE },
        {
          getNextPageParam: (page) => page.nextCursor,
          refetchInterval: PENDING_REFETCH_MS,
        },
      ),
    );
  const { data: agentNames } = useSuspenseQuery(
    trpc.mcp.agentNames.queryOptions(),
  );
  const plans = data.pages.flatMap((page) => page.items);
  if (plans.length === 0) return null;

  return (
    <section
      aria-labelledby="approval-history-heading"
      className="flex flex-col gap-4"
    >
      <h2
        id="approval-history-heading"
        className="font-display text-fg text-lg font-medium tracking-tight"
      >
        History
      </h2>
      <GlassPanel className="overflow-hidden">
        <ul className="divide-line divide-y">
          {plans.map((plan) => (
            <li key={plan.id}>
              <ApprovalHistoryRow plan={plan} agentNames={agentNames} />
            </li>
          ))}
        </ul>
      </GlassPanel>
      {hasNextPage ? (
        <Button
          className="self-center"
          loading={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          Show older approvals
        </Button>
      ) : null}
    </section>
  );
}
