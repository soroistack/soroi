import type { ReactElement } from "react";
import type { ServerDetailData } from "~/features/servers/server-outputs";
import { cloneElement, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, Maximize2, PowerOff } from "lucide-react";
import { toast } from "sonner";
import { formatCents } from "~/features/billing/format-money";
import { useNow } from "~/features/databases/components/use-now";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { DiskChoice } from "~/features/servers/components/DiskChoice";
import { STOCK_CHECK_MINUTES } from "~/features/servers/stock-wait";
import { lastInStockLabel } from "~/features/servers/stock-wait";
import { useCanManage } from "~/features/workspaces/components/use-can-manage";
import { prefetchOnIntent } from "~/platform/prefetch-on-intent";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Select } from "~/ui/Select";
import { Spinner } from "~/ui/Spinner";

interface ResizeServerDialogProps {
  server: ServerDetailData;
  onPlanStarted: (planId: string) => void;
  // Preselects a type, e.g. from the apps advice "upgrade to CX33".
  initialTarget?: string;
  trigger?: ReactElement;
}

export function ResizeServerDialog({
  server,
  onPlanStarted,
  initialTarget,
  trigger,
}: ResizeServerDialogProps) {
  const trpc = useTRPC();
  const canManage = useCanManage();
  const queryClient = useQueryClient();
  const now = useNow();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<string | null>(initialTarget ?? null);
  const [upgradeDisk, setUpgradeDisk] = useState(true);
  // client-query: dialog data. The trigger prefetches it on intent, so the dialog opens
  // filled. It loads here only when the click comes first.
  const options = useQuery({
    ...trpc.servers.createOptions.queryOptions(),
    enabled: open,
  });
  const intent = prefetchOnIntent(
    () =>
      void queryClient.prefetchQuery(trpc.servers.createOptions.queryOptions()),
  );
  const flow = usePlannedChange(trpc.servers, {
    onExecuted: ({ plan }) => {
      setOpen(false);
      onPlanStarted(plan.id);
    },
  });
  const queueResize = useMutation(
    trpc.servers.queueForStock.mutationOptions({
      onSuccess: async () => {
        setOpen(false);
        toast.success(
          `Resize of "${server.name}" queued. Soroi Deploy runs it when there is stock.`,
        );
        await queryClient.invalidateQueries({
          queryKey: trpc.servers.stockWaits.queryKey(),
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const off = server.status === "off";
  const types = (options.data?.serverTypes ?? []).filter(
    (type) =>
      type.name !== server.serverType.name &&
      type.architecture === server.serverType.architecture &&
      type.diskGb >= server.primaryDiskGb &&
      (type.availableIn.includes(server.location) ||
        type.queueableIn.includes(server.location)) &&
      type.locked === null,
  );
  const chosen = types.find((type) => type.name === target);
  const outOfStock =
    chosen !== undefined && !chosen.availableIn.includes(server.location);
  const resizeInput = chosen
    ? {
        id: server.id,
        serverType: chosen.name,
        upgradeDisk: upgradeDisk && chosen.diskGb > server.primaryDiskGb,
      }
    : null;

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        trigger={
          trigger ? (
            cloneElement(trigger, intent)
          ) : (
            <Button variant="secondary" {...intent}>
              <Maximize2 />
              Resize
            </Button>
          )
        }
        title={`Resize "${server.name}"`}
        description="The type changes only while the server is off. Your data stays."
      >
        {options.isPending ? (
          <Spinner />
        ) : (
          <div className="flex flex-col gap-4">
            <Select
              items={types.map((type) => {
                const price = type.prices.find(
                  (entry) => entry.location === server.location,
                );
                const lastStock = type.lastInStock.find(
                  (entry) => entry.location === server.location,
                );
                const stock = type.availableIn.includes(server.location)
                  ? ""
                  : ` · out of stock${lastStock ? ` (${lastInStockLabel(lastStock, now).toLowerCase()})` : ""}`;
                return {
                  value: type.name,
                  label: `${type.name.toUpperCase()} · ${type.cores} vCPU · ${type.memoryGb} GB · ${type.diskGb} GB`,
                  detail: price
                    ? `${formatCents(price.monthlyCents)}/mo${stock}`
                    : stock,
                };
              })}
              value={target}
              onValueChange={setTarget}
              placeholder="Pick a server type"
            />
            {chosen && chosen.diskGb > server.primaryDiskGb ? (
              <DiskChoice
                currentType={server.serverType.name}
                currentDiskGb={server.primaryDiskGb}
                targetDiskGb={chosen.diskGb}
                upgradeDisk={upgradeDisk}
                onChange={setUpgradeDisk}
              />
            ) : null}
            {outOfStock ? (
              <Alert tone="info">
                {chosen.name.toUpperCase()} is out of stock here. Soroi Deploy
                checks every {STOCK_CHECK_MINUTES} minutes. When stock appears,
                Soroi Deploy shuts the server down, resizes it and starts it
                again, so expect about 1–2 minutes of downtime at that moment.
                If the server is off then, it stays off. You can cancel on the
                Servers page until it starts.
              </Alert>
            ) : !off ? (
              <p className="text-fg-muted text-sm">
                {canManage
                  ? "Shut the server down first. Soroi Deploy asks the operating system to stop, so nothing is lost."
                  : "An owner or admin has to shut the server down first."}
              </p>
            ) : null}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              {!canManage && (outOfStock || !off) ? null : outOfStock ? (
                <Button
                  variant="primary"
                  loading={queueResize.isPending}
                  onClick={() => {
                    if (!resizeInput) return;
                    queueResize.mutate({
                      operation: "server.resize",
                      input: resizeInput,
                    });
                  }}
                >
                  <Clock />
                  Queue resize
                </Button>
              ) : !off ? (
                <Button
                  variant="primary"
                  loading={flow.planning}
                  onClick={() =>
                    void flow.start({
                      operation: "server.power",
                      input: { id: server.id, command: "shutdown" },
                    })
                  }
                >
                  <PowerOff />
                  Shut down server
                </Button>
              ) : (
                <Button
                  variant="primary"
                  disabled={!resizeInput}
                  loading={flow.planning}
                  onClick={() => {
                    if (!resizeInput) return;
                    setOpen(false);
                    void flow.start({
                      operation: "server.resize",
                      input: resizeInput,
                    });
                  }}
                >
                  Review resize
                </Button>
              )}
            </div>
          </div>
        )}
      </Dialog>
      <PlanConfirmDialog change={flow} confirmLabel="Resize server" />
    </>
  );
}
