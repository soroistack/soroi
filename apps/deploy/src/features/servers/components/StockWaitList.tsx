import type { StockWaitRow } from "~/features/servers/server-outputs";
import type { ResourceStatus } from "~/ui/resource-status";
import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Hourglass } from "lucide-react";
import { toast } from "sonner";
import { TimeAgo } from "~/features/databases/components/TimeAgo";
import { Rich } from "~/features/i18n/components/Rich";
import { useT } from "~/features/i18n/use-t";
import { StockHistory } from "~/features/servers/components/StockHistory";
import {
  STOCK_CHECK_MINUTES,
  STOCK_WAIT_STATUS_KEYS,
} from "~/features/servers/stock-wait";
import { prefetchOnIntent } from "~/platform/prefetch-on-intent";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { cn } from "~/ui/class-names";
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
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [historyFor, setHistoryFor] = useState<string | null>(null);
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
          {t("servers.stockWaitList.waitingForStock")}
        </span>
      }
      description={t("servers.stockWaitList.description", {
        minutes: STOCK_CHECK_MINUTES,
      })}
    >
      <ul className="flex flex-col">
        {waits.map((wait) => {
          const historyOpen = historyFor === wait.id;
          const historyId = `stock-history-${wait.id}`;
          const pair = { serverType: wait.serverType, location: wait.location };
          return (
            <li
              key={wait.id}
              className="border-line flex flex-wrap items-center justify-between gap-3 border-b py-2.5 last:border-b-0"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-fg text-sm">
                  <span className="font-mono">{wait.label}</span>
                  <span className="text-fg-muted">
                    {" · "}
                    <Rich
                      id={
                        wait.operation === "server.create"
                          ? "servers.stockWaitList.launchIn"
                          : "servers.stockWaitList.resizeIn"
                      }
                      values={{ type: wait.serverType, city: wait.city }}
                      tags={{
                        type: (children) => (
                          <span className="font-mono uppercase">
                            {children}
                          </span>
                        ),
                      }}
                    />
                  </span>
                </span>
                <span className="text-fg-subtle text-xs">
                  {t("servers.stockWaitList.queued")}
                  <TimeAgo at={wait.createdAt} />
                </span>
                {wait.status === "failed" && wait.error ? (
                  <span className="text-danger text-[0.8125rem]">
                    {t("servers.stockWaitList.failed", { error: wait.error })}
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-3 text-[0.8125rem]">
                <StatusDot
                  status={DOT_STATUS[wait.status]}
                  showLabel
                  label={t(STOCK_WAIT_STATUS_KEYS[wait.status])}
                />
                {wait.status === "done" && wait.serverId ? (
                  <Link
                    to="/servers/$serverId"
                    params={{ serverId: wait.serverId }}
                    className="text-fg underline"
                  >
                    {t("servers.stockWaitList.open")}
                  </Link>
                ) : null}
                <Button
                  size="sm"
                  variant="ghost"
                  aria-expanded={historyOpen}
                  aria-controls={historyOpen ? historyId : undefined}
                  onClick={() => setHistoryFor(historyOpen ? null : wait.id)}
                  {...prefetchOnIntent(
                    () =>
                      void queryClient.prefetchQuery(
                        trpc.servers.stockHistory.queryOptions(pair),
                      ),
                  )}
                >
                  {t("servers.stockWaitList.history")}
                  <ChevronDown
                    aria-hidden
                    className={cn(
                      "transition-transform duration-150",
                      historyOpen && "rotate-180",
                    )}
                  />
                </Button>
                {wait.status === "waiting" ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={
                      cancel.isPending && cancel.variables.id === wait.id
                    }
                    onClick={() => cancel.mutate({ id: wait.id })}
                  >
                    {t("servers.stockWaitList.cancel")}
                  </Button>
                ) : null}
              </div>
              {historyOpen ? (
                <div className="basis-full pb-1">
                  <StockHistory id={historyId} {...pair} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
