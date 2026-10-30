import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { ActionProgress } from "~/features/operations/components/ActionProgress";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { snapshotDescriptionSchema } from "~/features/snapshots/snapshots";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";

export function CreateSnapshotDialog() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: servers } = useSuspenseQuery(
    trpc.snapshots.servers.queryOptions(),
  );
  const [open, setOpen] = useState(false);
  const [serverId, setServerId] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [runningPlanId, setRunningPlanId] = useState<string | null>(null);

  async function refresh() {
    await queryClient.invalidateQueries({
      queryKey: trpc.snapshots.list.queryKey(),
    });
  }

  // Hetzner copies the disk for minutes, so the dialog streams the progress after the confirm.
  const change = usePlannedChange(trpc.snapshots, {
    onExecuted: async ({ plan }) => {
      setRunningPlanId(plan.id);
      await refresh();
    },
  });

  function close() {
    setRunningPlanId(null);
    setError(null);
    setOpen(false);
  }

  async function review() {
    const parsed = snapshotDescriptionSchema.safeParse(description);
    if (serverId === "") {
      setError("Choose a server.");
      return;
    }
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the description.");
      return;
    }
    setError(null);
    await change.start({
      operation: "snapshot.create",
      input: { serverId, description: parsed.data },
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
          setServerId(servers[0]?.id ?? "");
          setDescription("");
          setOpen(true);
        }}
        trigger={
          <Button variant="primary" disabled={servers.length === 0}>
            <Camera />
            Take snapshot
          </Button>
        }
        title={runningPlanId ? "Snapshot" : "Take snapshot"}
        description={
          runningPlanId
            ? "Hetzner copies the disk. You can close this window."
            : "A full copy of a server's disk. You can rebuild a server from it later."
        }
      >
        {runningPlanId ? (
          <div className="flex flex-col gap-5">
            <ActionProgress
              planId={runningPlanId}
              onSettled={() => {
                void refresh();
                toast.success("Snapshot is ready.");
              }}
            />
            <div className="flex justify-end">
              <Button variant="secondary" onClick={close}>
                Close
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
            <Field label="Server">
              <Select
                name="serverId"
                items={servers.map((server) => ({
                  value: server.id,
                  label: server.name,
                  detail: `${server.diskGb} GB disk`,
                }))}
                value={serverId}
                onValueChange={setServerId}
              />
            </Field>
            <Field label="Description" hint="For example, what changes next.">
              <Input
                name="description"
                autoComplete="off"
                placeholder="before upgrade"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </Field>
            {error ? <Alert>{error}</Alert> : null}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="ghost" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={change.planning}>
                Review snapshot
              </Button>
            </div>
          </form>
        )}
      </Dialog>
      <PlanConfirmDialog change={change} confirmLabel="Take snapshot" />
    </>
  );
}
