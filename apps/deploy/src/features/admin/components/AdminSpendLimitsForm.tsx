import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

interface AdminSpendLimitsFormProps {
  workspaceId: string;
  spendCapCents: number;
  capCeilingCents: number;
}

export function AdminSpendLimitsForm({
  workspaceId,
  spendCapCents,
  capCeilingCents,
}: AdminSpendLimitsFormProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const save = useMutation(
    trpc.admin.workspaces.setSpendLimits.mutationOptions(),
  );
  const [cap, setCap] = useState(String(spendCapCents));
  const [ceiling, setCeiling] = useState(String(capCeilingCents));
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    const next = {
      spendCapCents: Number(cap),
      capCeilingCents: Number(ceiling),
    };
    if (
      !Number.isInteger(next.spendCapCents) ||
      !Number.isInteger(next.capCeilingCents)
    ) {
      setError("Enter whole cents, e.g. 5000 for €50.");
      return;
    }
    try {
      await save.mutateAsync({ workspaceId, ...next });
    } catch (mutationError) {
      setError(
        mutationError instanceof Error ? mutationError.message : "Try again.",
      );
      return;
    }
    await queryClient.invalidateQueries({ queryKey: trpc.admin.pathKey() });
    toast.success("Spend limits saved.");
  }

  return (
    <form
      noValidate
      className="border-line flex flex-col gap-3 border-t pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <h3 className="text-fg text-sm font-semibold">Spend cap</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Cap in cents">
          <Input
            mono
            inputMode="numeric"
            value={cap}
            onChange={(event) => setCap(event.currentTarget.value)}
          />
        </Field>
        <Field
          label="Ceiling in cents"
          hint="The highest cap the workspace can set itself."
        >
          <Input
            mono
            inputMode="numeric"
            value={ceiling}
            onChange={(event) => setCeiling(event.currentTarget.value)}
          />
        </Field>
      </div>
      {error ? <Alert>{error}</Alert> : null}
      <Button type="submit" className="self-start" loading={save.isPending}>
        Save spend limits
      </Button>
    </form>
  );
}
