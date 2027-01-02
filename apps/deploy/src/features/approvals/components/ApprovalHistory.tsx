import {
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import {
  HISTORY_PAGE_SIZE,
  PENDING_REFETCH_MS,
} from "~/features/approvals/approvals";
import { ApprovalHistoryRow } from "~/features/approvals/components/ApprovalHistoryRow";
import { useRunningPlans } from "~/features/approvals/components/use-approval-run";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Collapse } from "~/ui/Collapse";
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
  const running = new Set(useRunningPlans().map((plan) => plan.id));
  const plans = data.pages
    .flatMap((page) => page.items)
    .filter((plan) => !running.has(plan.id));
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
        <ul className="-mt-px">
          <AnimatePresence initial={false}>
            {plans.map((plan, index) => (
              <Collapse as="li" key={plan.id} enter={index < HISTORY_PAGE_SIZE}>
                <div className="border-line border-t">
                  <ApprovalHistoryRow plan={plan} agentNames={agentNames} />
                </div>
              </Collapse>
            ))}
          </AnimatePresence>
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
