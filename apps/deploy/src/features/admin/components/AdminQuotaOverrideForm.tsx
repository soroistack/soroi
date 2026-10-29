import type { QuotaLimits } from "~/features/billing/billing";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { QUOTA_COUNTERS, QUOTA_LABELS } from "~/features/billing/billing";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";

type Override = { [K in keyof QuotaLimits]: QuotaLimits[K] | null };
type Counter = (typeof QUOTA_COUNTERS)[number];

const DEDICATED_ITEMS = [
  { value: "tier", label: "Tier default" },
  { value: "allowed", label: "Allowed" },
  { value: "blocked", label: "Not allowed" },
] as const;

type DedicatedChoice = (typeof DEDICATED_ITEMS)[number]["value"];

interface AdminQuotaOverrideFormProps {
  workspaceId: string;
  override: Override | null;
  limits: QuotaLimits;
}

export function AdminQuotaOverrideForm({
  workspaceId,
  override,
  limits,
}: AdminQuotaOverrideFormProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const save = useMutation(
    trpc.admin.workspaces.setQuotaOverride.mutationOptions(),
  );
  const [counts, setCounts] = useState<Record<Counter, string>>(() => ({
    servers: override?.servers?.toString() ?? "",
    volumeGb: override?.volumeGb?.toString() ?? "",
    managedDatabases: override?.managedDatabases?.toString() ?? "",
    primaryIpv4: override?.primaryIpv4?.toString() ?? "",
    loadBalancers: override?.loadBalancers?.toString() ?? "",
  }));
  const [dedicated, setDedicated] = useState<DedicatedChoice>(
    override?.dedicatedCpu == null
      ? "tier"
      : override.dedicatedCpu
        ? "allowed"
        : "blocked",
  );
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    const parsed: Partial<Record<Counter, number | null>> = {};
    for (const counter of QUOTA_COUNTERS) {
      const raw = counts[counter].trim();
      const value = raw === "" ? null : Number(raw);
      if (value !== null && (!Number.isInteger(value) || value < 0)) {
        setError(
          `${QUOTA_LABELS[counter]}: enter a whole number or leave it empty.`,
        );
        return;
      }
      parsed[counter] = value;
    }
    try {
      await save.mutateAsync({
        workspaceId,
        servers: parsed.servers ?? null,
        volumeGb: parsed.volumeGb ?? null,
        managedDatabases: parsed.managedDatabases ?? null,
        primaryIpv4: parsed.primaryIpv4 ?? null,
        loadBalancers: parsed.loadBalancers ?? null,
        dedicatedCpu: dedicated === "tier" ? null : dedicated === "allowed",
      });
    } catch (mutationError) {
      setError(
        mutationError instanceof Error ? mutationError.message : "Try again.",
      );
      return;
    }
    await queryClient.invalidateQueries({ queryKey: trpc.admin.pathKey() });
    toast.success("Quota overrides saved.");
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
      <h3 className="text-fg text-sm font-semibold">Quota overrides</h3>
      <p className="text-fg-subtle text-[0.8125rem]">
        Leave a field empty to use the tier limit.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {QUOTA_COUNTERS.map((counter) => (
          <Field key={counter} label={QUOTA_LABELS[counter]}>
            <Input
              mono
              inputMode="numeric"
              placeholder={String(limits[counter])}
              value={counts[counter]}
              onChange={(event) => {
                const value = event.currentTarget.value;
                setCounts((current) => ({ ...current, [counter]: value }));
              }}
            />
          </Field>
        ))}
        <Field label={QUOTA_LABELS.dedicatedCpu}>
          <Select
            items={DEDICATED_ITEMS}
            value={dedicated}
            onValueChange={setDedicated}
          />
        </Field>
      </div>
      {error ? <Alert>{error}</Alert> : null}
      <Button type="submit" className="self-start" loading={save.isPending}>
        Save quota overrides
      </Button>
    </form>
  );
}
