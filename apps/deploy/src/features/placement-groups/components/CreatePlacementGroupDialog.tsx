import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { placementGroupNameSchema } from "~/features/placement-groups/placement-groups";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

export function CreatePlacementGroupDialog() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const change = usePlannedChange(trpc.placementGroups, {
    onExecuted: async ({ plan }) => {
      await queryClient.invalidateQueries({
        queryKey: trpc.placementGroups.list.queryKey(),
      });
      toast.success(`Placement group "${plan.subject.label}" created.`);
      setName("");
      setOpen(false);
    },
  });

  async function submit() {
    const parsed = placementGroupNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the name.");
      return;
    }
    setError(null);
    await change.start({
      operation: "placement_group.create",
      input: { name: parsed.data },
    });
  }

  return (
    <>
      <Dialog
        open={open && !change.planned}
        onOpenChange={(next) => {
          setOpen(next);
          setError(null);
        }}
        trigger={
          <Button variant="primary">
            <Plus />
            Create placement group
          </Button>
        }
        title="Create placement group"
        description="A spread group. Add servers to it when you launch them. Free."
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
              placeholder="web-replicas"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={change.planning}>
              Create placement group
            </Button>
          </div>
        </form>
      </Dialog>
      <PlanConfirmDialog
        change={change}
        confirmLabel="Create placement group"
      />
    </>
  );
}
