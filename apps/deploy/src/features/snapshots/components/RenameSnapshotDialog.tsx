import type { SnapshotRow } from "~/features/snapshots/snapshot-types";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { snapshotDescriptionSchema } from "~/features/snapshots/snapshots";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { IconButton } from "~/ui/IconButton";
import { Input } from "~/ui/Input";

export function RenameSnapshotDialog({ snapshot }: { snapshot: SnapshotRow }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState(snapshot.description);
  const [error, setError] = useState<string | null>(null);
  const change = usePlannedChange(trpc.snapshots, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({
        queryKey: trpc.snapshots.list.queryKey(),
      });
      toast.success("Snapshot renamed.");
      setOpen(false);
    },
  });

  async function submit() {
    const parsed = snapshotDescriptionSchema.safeParse(description);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the description.");
      return;
    }
    setError(null);
    await change.start({
      operation: "snapshot.rename",
      input: { id: snapshot.id, description: parsed.data },
    });
  }

  return (
    <>
      <Dialog
        open={open && !change.planned}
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
            <Button type="submit" variant="primary" loading={change.planning}>
              Rename snapshot
            </Button>
          </div>
        </form>
      </Dialog>
      <PlanConfirmDialog change={change} confirmLabel="Rename snapshot" />
    </>
  );
}
