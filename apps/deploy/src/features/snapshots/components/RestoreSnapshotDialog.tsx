import type { SnapshotRow } from "~/features/snapshots/snapshot-types";
import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { toast } from "sonner";
import { ActionProgress } from "~/features/operations/components/ActionProgress";
import { useSnapshotActions } from "~/features/snapshots/use-snapshot-actions";
import { PlanSummary } from "~/features/volumes/components/PlanSummary";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { IconButton } from "~/ui/IconButton";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";

type Step =
  | { kind: "form" }
  | { kind: "review"; planId: string; effects: string[]; serverName: string }
  | { kind: "running"; planId: string };

// Rebuilds a server from the snapshot. The person types the server name to confirm.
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
  const actions = useSnapshotActions();
  const [open, setOpen] = useState(false);
  const [serverId, setServerId] = useState("");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>({ kind: "form" });

  function close() {
    if (step.kind === "review") actions.cancel(step.planId);
    setStep({ kind: "form" });
    setError(null);
    setOpen(false);
  }

  async function review() {
    const server = targets.find((entry) => entry.id === serverId);
    if (!server) {
      setError("Choose a server.");
      return;
    }
    setError(null);
    try {
      const planned = await actions.plan({
        operation: "snapshot.restore",
        input: { id: snapshot.id, serverId },
      });
      if (planned.decision.outcome === "reject") {
        setError(planned.decision.reason);
        return;
      }
      setTyped("");
      setStep({
        kind: "review",
        planId: planned.plan.id,
        effects: planned.plan.effects,
        serverName: server.name,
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
      setError(failure instanceof Error ? failure.message : "Restore failed.");
      return;
    }
    setStep({ kind: "running", planId });
  }

  return (
    <Dialog
      open={open}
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
      title={
        step.kind === "review"
          ? `Replace all data on "${step.serverName}"?`
          : `Restore from "${snapshot.description}"`
      }
      description={
        step.kind === "review"
          ? "This happens when you confirm:"
          : step.kind === "form"
            ? "Rebuilds an existing server from this snapshot. Everything on its disk is replaced."
            : "The server is being rebuilt."
      }
    >
      {step.kind === "running" ? (
        <div className="flex flex-col gap-5">
          <ActionProgress
            planId={step.planId}
            onSettled={() => toast.success("Server rebuilt from snapshot.")}
          />
          <div className="flex justify-end">
            <Button variant="secondary" onClick={close}>
              Close
            </Button>
          </div>
        </div>
      ) : step.kind === "review" ? (
        <div className="flex flex-col gap-5">
          <PlanSummary effects={step.effects} />
          <Field label={`Type ${step.serverName} to confirm`}>
            <Input
              name="confirm"
              autoComplete="off"
              mono
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
          </Field>
          {error ? <Alert>{error}</Alert> : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={typed !== step.serverName}
              loading={actions.confirming}
              onClick={() => void run(step.planId)}
            >
              Rebuild server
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
              loading={actions.planning}
            >
              Review restore
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
