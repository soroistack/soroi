import type { ReactElement } from "react";
import type { ServerDetailData } from "~/features/servers/server-outputs";
import { cloneElement, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Maximize2, PowerOff } from "lucide-react";
import { formatCents } from "~/features/billing/format-money";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { prefetchOnIntent } from "~/platform/prefetch-on-intent";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Checkbox } from "~/ui/Checkbox";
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
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<string | null>(initialTarget ?? null);
  const [upgradeDisk, setUpgradeDisk] = useState(false);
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
  const off = server.status === "off";
  const types = (options.data?.serverTypes ?? []).filter(
    (type) =>
      type.name !== server.serverType.name &&
      type.architecture === server.serverType.architecture &&
      type.diskGb >= server.primaryDiskGb &&
      type.availableIn.includes(server.location) &&
      type.locked === null,
  );
  const chosen = types.find((type) => type.name === target);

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
        description="Hetzner changes the type only while the server is off. Your data stays."
      >
        {!off ? (
          <div className="flex flex-col gap-4">
            <p className="text-fg-muted text-sm">
              Shut the server down first. Dokkr asks the operating system to
              stop, so nothing is lost.
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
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
            </div>
          </div>
        ) : options.isPending ? (
          <Spinner />
        ) : (
          <div className="flex flex-col gap-4">
            <Select
              items={types.map((type) => {
                const price = type.prices.find(
                  (entry) => entry.location === server.location,
                );
                return {
                  value: type.name,
                  label: `${type.name.toUpperCase()} · ${type.cores} vCPU · ${type.memoryGb} GB · ${type.diskGb} GB`,
                  detail: price ? `${formatCents(price.monthlyCents)}/mo` : "",
                };
              })}
              value={target}
              onValueChange={setTarget}
              placeholder="Pick a server type"
            />
            {chosen && chosen.diskGb > server.primaryDiskGb ? (
              <Checkbox
                checked={upgradeDisk}
                onCheckedChange={(checked) => setUpgradeDisk(checked)}
                label={`Grow the disk to ${chosen.diskGb} GB. You cannot size down again.`}
              />
            ) : null}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={!chosen}
                loading={flow.planning}
                onClick={() => {
                  if (!chosen) return;
                  setOpen(false);
                  void flow.start({
                    operation: "server.resize",
                    input: {
                      id: server.id,
                      serverType: chosen.name,
                      upgradeDisk:
                        upgradeDisk && chosen.diskGb > server.primaryDiskGb,
                    },
                  });
                }}
              >
                Review resize
              </Button>
            </div>
          </div>
        )}
      </Dialog>
      <PlanConfirmDialog change={flow} confirmLabel="Resize server" />
    </>
  );
}
