import type { VolumeDetail } from "~/features/volumes/volume-types";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Maximize2 } from "lucide-react";
import { toast } from "sonner";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { VolumePrice } from "~/features/volumes/components/VolumePrice";
import { MAX_VOLUME_GB, volumeSizeSchema } from "~/features/volumes/volumes";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

export function ResizeVolumeDialog({ volume }: { volume: VolumeDetail }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [sizeGb, setSizeGb] = useState(volume.sizeGb + 10);
  const [error, setError] = useState<string | null>(null);
  const change = usePlannedChange(trpc.volumes, {
    onExecuted: async () => {
      toast.success(`Volume grown to ${sizeGb} GB.`);
      setOpen(false);
      await queryClient.invalidateQueries({
        queryKey: trpc.volumes.pathKey(),
      });
    },
  });

  function close() {
    setError(null);
    setOpen(false);
  }

  async function review() {
    const parsed = volumeSizeSchema.safeParse(sizeGb);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the size.");
      return;
    }
    if (parsed.data <= volume.sizeGb) {
      setError(`Volumes only grow. Choose more than ${volume.sizeGb} GB.`);
      return;
    }
    setError(null);
    await change.start({
      operation: "volume.resize",
      input: { id: volume.id, sizeGb: parsed.data },
    });
  }

  return (
    <>
      <Dialog
        open={open && !change.planned}
        onOpenChange={(next) => {
          if (!next) {
            close();
            return;
          }
          setSizeGb(Math.min(volume.sizeGb + 10, MAX_VOLUME_GB));
          setOpen(true);
        }}
        trigger={
          <Button variant="secondary" disabled={volume.sizeGb >= MAX_VOLUME_GB}>
            <Maximize2 />
            Grow
          </Button>
        }
        title={`Grow "${volume.name}"`}
        description={`Now ${volume.sizeGb} GB. Volumes cannot shrink later.`}
      >
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void review();
          }}
        >
          <Field label="New size in GB" error={error}>
            <Input
              name="sizeGb"
              type="number"
              inputMode="numeric"
              mono
              min={volume.sizeGb + 1}
              max={MAX_VOLUME_GB}
              step={1}
              value={Number.isNaN(sizeGb) ? "" : sizeGb}
              onChange={(event) => setSizeGb(event.target.valueAsNumber)}
            />
          </Field>
          <VolumePrice sizeGb={sizeGb} location={volume.location} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={change.planning}>
              Review size
            </Button>
          </div>
        </form>
      </Dialog>
      <PlanConfirmDialog change={change} confirmLabel="Grow volume" />
    </>
  );
}
