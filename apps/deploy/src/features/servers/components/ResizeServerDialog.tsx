import type { ReactElement } from "react";
import type { ServerDetailData } from "~/features/servers/server-outputs";
import { cloneElement, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, Maximize2, PowerOff } from "lucide-react";
import { toast } from "sonner";
import { formatCents } from "~/features/billing/format-money";
import { useNow } from "~/features/databases/components/use-now";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { DiskChoice } from "~/features/servers/components/DiskChoice";
import { STOCK_CHECK_MINUTES } from "~/features/servers/stock-wait";
import { lastInStockLabel } from "~/features/servers/stock-wait";
import { prefetchOnIntent } from "~/platform/prefetch-on-intent";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Select } from "~/ui/Select";
import { Spinner } from "~/ui/Spinner";
import { useFormat } from "~/features/i18n/use-t";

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
  const format = useFormat();
  const t = useT();
  const trpc = useTRPC();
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
          t("servers.resizeServerDialog.queued", { name: server.name }),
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
              {t("servers.resizeServerDialog.resize")}
            </Button>
          )
        }
        title={t("servers.resizeServerDialog.title", { name: server.name })}
        description={t("servers.resizeServerDialog.theTypeChangesOnly")}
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
                  : ` · ${
                      lastStock
                        ? t("servers.resizeServerDialog.outOfStockLast", { last: lastInStockLabel(t, format, lastStock, now) })
                        : t("servers.resizeServerDialog.outOfStock")
                    }`;
                return {
                  value: type.name,
                  label: t("servers.resizeServerDialog.typeSpecs", {
                    type: type.name.toUpperCase(),
                    cores: type.cores,
                    memory: type.memoryGb,
                    disk: type.diskGb,
                  }),
                  detail: price
                    ? `${t("common.perMonth", { price: format.money(price.monthlyCents) })}${stock}`
                    : stock,
                };
              })}
              value={target}
              onValueChange={setTarget}
              placeholder={t("servers.resizeServerDialog.pickAServerType")}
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
                {t("servers.resizeServerDialog.isOutOfStock", {
                  upperCase: chosen.name.toUpperCase(),
                  STOCK_CHECK_MINUTES,
                })}
              </Alert>
            ) : !off ? (
              <p className="text-fg-muted text-sm">
                {t("servers.resizeServerDialog.shutTheServerDown")}
              </p>
            ) : null}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="ghost" onClick={() => setOpen(false)}>
                {t("servers.resizeServerDialog.cancel")}
              </Button>
              {outOfStock ? (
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
                  {t("servers.resizeServerDialog.queueResize")}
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
                  {t("servers.resizeServerDialog.shutDownServer")}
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
                  {t("servers.resizeServerDialog.reviewResize")}
                </Button>
              )}
            </div>
          </div>
        )}
      </Dialog>
      <PlanConfirmDialog
        change={flow}
        confirmLabel={t("servers.resizeServerDialog.resizeServer")}
      />
    </>
  );
}
