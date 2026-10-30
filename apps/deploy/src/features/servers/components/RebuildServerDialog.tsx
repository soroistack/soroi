import type { ServerDetailData } from "~/features/servers/server-outputs";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Select } from "~/ui/Select";
import { Spinner } from "~/ui/Spinner";

interface RebuildServerDialogProps {
  server: ServerDetailData;
  onPlanStarted: (planId: string) => void;
}

export function RebuildServerDialog({
  server,
  onPlanStarted,
}: RebuildServerDialogProps) {
  const trpc = useTRPC();
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState<string | null>(server.image?.name ?? null);
  const options = useQuery({
    ...trpc.servers.createOptions.queryOptions(),
    enabled: open,
  });
  const flow = usePlannedChange(trpc.servers, {
    onExecuted: ({ plan }) => onPlanStarted(plan.id),
  });
  const architecture = server.serverType.architecture;
  const items = (options.data?.images ?? []).flatMap((group) =>
    group.versions
      .filter((version) => version.architectures.includes(architecture))
      .map((version) => ({
        value: version.name,
        label: version.description,
        detail: version.name,
      })),
  );

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        trigger={
          <Button variant="secondary">
            <RotateCcw />
            Rebuild
          </Button>
        }
        title={`Rebuild "${server.name}"`}
        description="Pick the operating system. The next step shows exactly what is erased."
      >
        <div className="flex flex-col gap-4">
          {options.isPending ? (
            <Spinner />
          ) : (
            <Select
              items={items}
              value={image}
              onValueChange={setImage}
              placeholder="Pick an image"
            />
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={!image}
              loading={flow.planning}
              onClick={() => {
                if (!image) return;
                setOpen(false);
                void flow.start({
                  operation: "server.rebuild",
                  input: { id: server.id, image },
                });
              }}
            >
              Review rebuild
            </Button>
          </div>
        </div>
      </Dialog>
      <PlanConfirmDialog change={flow} confirmLabel="Rebuild server" />
    </>
  );
}
