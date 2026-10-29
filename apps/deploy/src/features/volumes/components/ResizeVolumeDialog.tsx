import type { PlanCost } from "~/features/operations/operations";
import type { VolumeDetail } from "~/features/volumes/volume-types";
import { useState } from "react";
import { Maximize2 } from "lucide-react";
import { toast } from "sonner";
import { PlanSummary } from "~/features/volumes/components/PlanSummary";
import { VolumePrice } from "~/features/volumes/components/VolumePrice";
import { useVolumeActions } from "~/features/volumes/use-volume-actions";
import { MAX_VOLUME_GB, volumeSizeSchema } from "~/features/volumes/volumes";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

interface PendingPlan {
  id: string;
  effects: string[];
  cost: PlanCost;
}

export function ResizeVolumeDialog({ volume }: { volume: VolumeDetail }) {
  const actions = useVolumeActions();
  const [open, setOpen] = useState(false);
  const [sizeGb, setSizeGb] = useState(volume.sizeGb + 10);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingPlan | null>(null);

  function close() {
    if (pending) actions.cancel(pending.id);
    setPending(null);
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
    try {
      const planned = await actions.plan({
        operation: "volume.resize",
        input: { id: volume.id, sizeGb: parsed.data },
      });
      if (planned.decision.outcome === "reject") {
        setError(planned.decision.reason);
        return;
      }
      setPending({
        id: planned.plan.id,
        effects: planned.plan.effects,
        cost: planned.plan.cost,
      });
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Orbit could not plan it.",
      );
    }
  }

  async function run(planId: string) {
    try {
      await actions.confirm(planId);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Resize failed.");
      return;
    }
    toast.success(`Volume grown to ${sizeGb} GB.`);
    setPending(null);
    setOpen(false);
  }

  return (
    <Dialog
      open={open}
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
      title={pending ? "Confirm new size" : `Grow "${volume.name}"`}
      description={
        pending
          ? "This happens when you confirm:"
          : `Now ${volume.sizeGb} GB. Volumes cannot shrink later.`
      }
    >
      {pending ? (
        <div className="flex flex-col gap-5">
          <PlanSummary effects={pending.effects} cost={pending.cost} />
          {error ? <Alert>{error}</Alert> : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="ghost"
              onClick={() => {
                actions.cancel(pending.id);
                setPending(null);
              }}
            >
              Back
            </Button>
            <Button
              variant="primary"
              loading={actions.confirming}
              onClick={() => void run(pending.id)}
            >
              Grow volume
            </Button>
          </div>
        </div>
      ) : (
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
            <Button type="submit" variant="primary" loading={actions.planning}>
              Review size
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
