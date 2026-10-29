import type { VolumeDetail } from "~/features/volumes/volume-types";
import { useState } from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { useVolumeActions } from "~/features/volumes/use-volume-actions";
import { volumeNameSchema } from "~/features/volumes/volumes";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

export function RenameVolumeDialog({ volume }: { volume: VolumeDetail }) {
  const actions = useVolumeActions();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(volume.name);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const parsed = volumeNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the name.");
      return;
    }
    setError(null);
    try {
      const planned = await actions.plan({
        operation: "volume.rename",
        input: { id: volume.id, name: parsed.data },
      });
      if (planned.plan.status !== "executed") {
        setError(planned.plan.error ?? "Orbit could not rename the volume.");
        return;
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Renaming failed.");
      return;
    }
    toast.success(`Volume renamed to "${parsed.data}".`);
    setOpen(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setName(volume.name);
        setError(null);
      }}
      trigger={
        <Button variant="secondary">
          <Pencil />
          Rename
        </Button>
      }
      title="Rename volume"
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Field label="Name" error={error}>
          <Input
            name="name"
            autoComplete="off"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={actions.planning}>
            Rename volume
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
