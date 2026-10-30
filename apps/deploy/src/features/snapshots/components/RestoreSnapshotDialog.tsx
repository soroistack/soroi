import type { SnapshotRow } from "~/features/snapshots/snapshot-types";
import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { toast } from "sonner";
import { ActionProgress } from "~/features/operations/components/ActionProgress";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { IconButton } from "~/ui/IconButton";
import { Select } from "~/ui/Select";

// Rebuilds a server from the snapshot. The confirm dialog asks for the server name.
export function RestoreSnapshotDialog({ snapshot }: { snapshot: SnapshotRow }) {
  const trpc = useTRPC();
  const { data: servers } = useSuspenseQuery(
    trpc.snapshots.servers.queryOptions(),
  );
  const targets = servers.filter(
    (server) =>
      server.architecture === snapshot.architecture &&
      server.diskGb >= snapshot.diskSizeGb,
  );
  const [open, setOpen] = useState(false);
  const [serverId, setServerId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [runningPlanId, setRunningPlanId] = useState<string | null>(null);
  const change = usePlannedChange(trpc.snapshots, {
    onExecuted: ({ plan }) => setRunningPlanId(plan.id),
  });

  function close() {
    setRunningPlanId(null);
    setError(null);
    setOpen(false);
  }

  async function review() {
    if (!targets.some((entry) => entry.id === serverId)) {
      setError("Choose a server.");
      return;
    }
    setError(null);
    await change.start({
      operation: "snapshot.restore",
      input: { id: snapshot.id, serverId },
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
          setServerId(targets[0]?.id ?? "");
          setOpen(true);
        }}
        trigger={
          <IconButton
            size="sm"
            label={`Restore a server from snapshot ${snapshot.description}`}
            icon={<History />}
            disabled={snapshot.status !== "available"}
          />
        }
        title={`Restore from "${snapshot.description}"`}
        description={
          runningPlanId
            ? "The server is being rebuilt."
            : "Rebuilds an existing server from this snapshot. Everything on its disk is replaced."
        }
      >
        {runningPlanId ? (
          <div className="flex flex-col gap-5">
            <ActionProgress
              planId={runningPlanId}
              onSettled={() => toast.success("Server rebuilt from snapshot.")}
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
            <Field
              label="Server to rebuild"
              hint={`Servers with ${snapshot.architecture} CPUs and at least ${snapshot.diskSizeGb} GB disk.`}
            >
              <Select
                name="serverId"
                disabled={targets.length === 0}
                placeholder="No matching servers"
                items={targets.map((server) => ({
                  value: server.id,
                  label: server.name,
                  detail: `${server.diskGb} GB disk`,
                }))}
                value={serverId}
                onValueChange={setServerId}
              />
            </Field>
            {error ? <Alert>{error}</Alert> : null}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="ghost" onClick={close}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="danger"
                disabled={targets.length === 0}
                loading={change.planning}
              >
                Review restore
              </Button>
            </div>
          </form>
        )}
      </Dialog>
      <PlanConfirmDialog change={change} confirmLabel="Rebuild server" />
    </>
  );
}
