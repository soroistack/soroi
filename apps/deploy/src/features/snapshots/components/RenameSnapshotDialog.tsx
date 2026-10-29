import type { SnapshotRow } from "~/features/snapshots/snapshot-types";
import { useState } from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { snapshotDescriptionSchema } from "~/features/snapshots/snapshots";
import { useSnapshotActions } from "~/features/snapshots/use-snapshot-actions";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { IconButton } from "~/ui/IconButton";
import { Input } from "~/ui/Input";

export function RenameSnapshotDialog({ snapshot }: { snapshot: SnapshotRow }) {
  const actions = useSnapshotActions();
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState(snapshot.description);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const parsed = snapshotDescriptionSchema.safeParse(description);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the description.");
      return;
    }
    setError(null);
    try {
      const planned = await actions.plan({
        operation: "snapshot.rename",
        input: { id: snapshot.id, description: parsed.data },
      });
      if (planned.plan.status !== "executed") {
        setError(planned.plan.error ?? "Orbit could not rename it.");
        return;
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Renaming failed.");
      return;
    }
    toast.success("Snapshot renamed.");
    setOpen(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setDescription(snapshot.description);
        setError(null);
      }}
      trigger={
        <IconButton
          size="sm"
          label={`Rename snapshot ${snapshot.description}`}
          icon={<Pencil />}
        />
      }
      title="Rename snapshot"
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Field label="Description" error={error}>
          <Input
            name="description"
            autoComplete="off"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={actions.planning}>
            Rename snapshot
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
