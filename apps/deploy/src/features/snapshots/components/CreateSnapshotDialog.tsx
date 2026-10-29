import type { PlanCost } from "~/features/operations/operations";
import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { ActionProgress } from "~/features/operations/components/ActionProgress";
import { snapshotDescriptionSchema } from "~/features/snapshots/snapshots";
import { useSnapshotActions } from "~/features/snapshots/use-snapshot-actions";
import { PlanSummary } from "~/features/volumes/components/PlanSummary";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";

type Step =
  | { kind: "form" }
  | { kind: "review"; planId: string; effects: string[]; cost: PlanCost }
  | { kind: "running"; planId: string };

export function CreateSnapshotDialog() {
  const trpc = useTRPC();
  const { data: servers } = useSuspenseQuery(
    trpc.snapshots.servers.queryOptions(),
  );
  const actions = useSnapshotActions();
  const [open, setOpen] = useState(false);
  const [serverId, setServerId] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>({ kind: "form" });

  function close() {
    if (step.kind === "review") actions.cancel(step.planId);
    setStep({ kind: "form" });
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
    try {
      const planned = await actions.plan({
        operation: "snapshot.create",
        input: { serverId, description: parsed.data },
      });
      if (planned.decision.outcome === "reject") {
        setError(planned.decision.reason);
        return;
      }
      setStep({
        kind: "review",
        planId: planned.plan.id,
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
      setError(
        failure instanceof Error ? failure.message : "The snapshot failed.",
      );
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
      title={step.kind === "form" ? "Take snapshot" : "Snapshot"}
      description={
        step.kind === "review"
          ? "This happens when you confirm:"
          : step.kind === "form"
            ? "A full copy of a server's disk. You can rebuild a server from it later."
            : "Hetzner copies the disk. You can close this window."
      }
    >
      {step.kind === "running" ? (
        <div className="flex flex-col gap-5">
          <ActionProgress
            planId={step.planId}
            onSettled={() => {
              void actions.refresh();
              toast.success("Snapshot is ready.");
            }}
          />
          <div className="flex justify-end">
            <Button variant="secondary" onClick={close}>
              Close
            </Button>
          </div>
        </div>
      ) : step.kind === "review" ? (
        <div className="flex flex-col gap-5">
          <PlanSummary effects={step.effects} cost={step.cost} />
          {error ? <Alert>{error}</Alert> : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="ghost"
              onClick={() => {
                actions.cancel(step.planId);
                setStep({ kind: "form" });
              }}
            >
              Back
            </Button>
            <Button
              variant="primary"
              loading={actions.confirming}
              onClick={() => void run(step.planId)}
            >
              Take snapshot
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
            <Button type="submit" variant="primary" loading={actions.planning}>
              Review snapshot
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
