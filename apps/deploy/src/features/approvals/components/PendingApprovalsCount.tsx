import { useSuspenseQuery } from "@tanstack/react-query";
import { PENDING_REFETCH_MS } from "~/features/approvals/approvals";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";

// Live count next to the Approvals nav item. Renders nothing when no plan waits.
export function PendingApprovalsCount() {
  const t = useT();
  const trpc = useTRPC();
  // The `_app` loader fetched the list. After load it refreshes on an interval.
  const { data: plans } = useSuspenseQuery(
    trpc.operations.listPending.queryOptions(undefined, {
      refetchInterval: PENDING_REFETCH_MS,
    }),
  );
  const count = plans.length;
  if (count === 0) return null;

  return (
    <span className="rounded-chip border-plasma/35 bg-plasma/15 text-plasma relative ml-auto inline-flex h-5 min-w-5 items-center justify-center border px-1.5 font-mono text-xs tabular-nums">
      {count}
      <span className="sr-only">
        {" "}
        {t("approvals.pendingApprovalsCount.plansWaitForApproval")}
      </span>
    </span>
  );
}
