import type { StockWaitRow } from "~/features/servers/server-outputs";
import type { ResourceStatus } from "~/ui/resource-status";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Hourglass } from "lucide-react";
import { toast } from "sonner";
import { TimeAgo } from "~/features/databases/components/TimeAgo";
import {
  STOCK_CHECK_MINUTES,
  STOCK_WAIT_STATUS_LABELS,
} from "~/features/servers/stock-wait";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { StatusDot } from "~/ui/StatusDot";

const DOT_STATUS: Record<StockWaitRow["status"], ResourceStatus> = {
  waiting: "pending_approval",
  launching: "starting",
  stopping: "stopping",
  resizing: "starting",
  starting: "starting",
  done: "running",
  failed: "error",
  cancelled: "off",
};

const REFRESH_MS = 30_000;

export function StockWaitList() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: waits } = useSuspenseQuery({
    ...trpc.servers.stockWaits.queryOptions(),
    refetchInterval: REFRESH_MS,
  });
  const cancel = useMutation(
    trpc.servers.cancelStockWait.mutationOptions({
      onSuccess: async () => {
        toast.success("Cancelled.");
        await queryClient.invalidateQueries({
          queryKey: trpc.servers.stockWaits.queryKey(),
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  if (waits.length === 0) return null;

  return (
    <Card
      title={
        <span className="font-display inline-flex items-center gap-3 text-lg font-medium tracking-tight">
          <Hourglass aria-hidden className="text-ion size-5" />
          Waiting for stock
        </span>
      }
      description={`Dokkr checks every ${STOCK_CHECK_MINUTES} minutes and runs each one as soon as its location has stock.`}
    >
      <ul className="flex flex-col">
        {waits.map((wait) => (
          <li
            key={wait.id}
            className="border-line flex flex-wrap items-center justify-between gap-3 border-b py-2.5 last:border-b-0"
          >
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-fg text-sm">
                <span className="font-mono">{wait.label}</span>
                <span className="text-fg-muted">
                  {wait.operation === "server.create"
                    ? " · launch "
                    : " · resize to "}
                  <span className="font-mono uppercase">{wait.serverType}</span>{" "}
                  in {wait.city}
                </span>
              </span>
              <span className="text-fg-subtle text-xs">
                Queued <TimeAgo at={wait.createdAt} />
              </span>
              {wait.status === "failed" && wait.error ? (
                <span className="text-danger text-[0.8125rem]">
                  Failed: {wait.error}
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-3 text-[0.8125rem]">
              <StatusDot
                status={DOT_STATUS[wait.status]}
                showLabel
                label={STOCK_WAIT_STATUS_LABELS[wait.status]}
              />
              {wait.status === "done" && wait.serverId ? (
                <Link
                  to="/servers/$serverId"
                  params={{ serverId: wait.serverId }}
                  className="text-fg underline"
                >
                  Open
                </Link>
              ) : null}
              {wait.status === "waiting" ? (
                <Button
                  size="sm"
                  variant="ghost"
                  loading={cancel.isPending && cancel.variables.id === wait.id}
                  onClick={() => cancel.mutate({ id: wait.id })}
                >
                  Cancel
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
