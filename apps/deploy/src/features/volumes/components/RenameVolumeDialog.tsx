import type { VolumeDetail } from "~/features/volumes/volume-types";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { volumeNameSchema } from "~/features/volumes/volumes";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

export function RenameVolumeDialog({ volume }: { volume: VolumeDetail }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(volume.name);
  const [error, setError] = useState<string | null>(null);
  const change = usePlannedChange(trpc.volumes, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({
        queryKey: trpc.volumes.pathKey(),
      });
      toast.success("Volume renamed.");
      setOpen(false);
    },
  });

  async function submit() {
    const parsed = volumeNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the name.");
      return;
    }
    setError(null);
    await change.start({
      operation: "volume.rename",
      input: { id: volume.id, name: parsed.data },
    });
  }

  return (
    <>
      <Dialog
        open={open && !change.planned}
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
            <Button type="submit" variant="primary" loading={change.planning}>
              Rename volume
            </Button>
          </div>
        </form>
      </Dialog>
      <PlanConfirmDialog change={change} confirmLabel="Rename volume" />
    </>
  );
}
