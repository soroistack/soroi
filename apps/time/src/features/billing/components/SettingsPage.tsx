import { useState } from "react";
import { Button, cn, inputClasses, PageHeader } from "@soroi/ui";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  MAX_MIN_MINUTES,
  ROUND_STEPS,
  ruledMs,
} from "~/features/billing/billing";
import { formatHours } from "~/features/clock/duration";
import { useRefresh } from "~/features/entries/components/use-refresh";
import { useTRPC } from "~/platform/trpc-client";

const EXAMPLE_MINUTES = [10, 40];

export function SettingsPage() {
  const trpc = useTRPC();
  const refresh = useRefresh();
  const { data: rule } = useSuspenseQuery(trpc.billing.rule.queryOptions());
  const [minMinutes, setMinMinutes] = useState(String(rule.minMinutes));
  const [roundMinutes, setRoundMinutes] = useState(rule.roundMinutes);
  const min = Number(minMinutes);
  const valid = Number.isInteger(min) && min >= 0 && min <= MAX_MIN_MINUTES;
  const save = useMutation(
    trpc.billing.setRule.mutationOptions({
      onSuccess: async () => {
        toast.success("Billing rule saved.");
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const next = { minMinutes: valid ? min : 0, roundMinutes };

  return (
    <>
      <PageHeader
        title="Settings"
        description="How worked hours become billed hours in the export."
      />
      <form
        className="rounded-panel bg-surface flex max-w-xl flex-col gap-5 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (valid) save.mutate(next);
        }}
      >
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-lg font-medium tracking-tight">
            Billed time
          </h2>
          <p className="text-fg-muted text-sm">
            Entries keep their real length. Only the bill changes: the export
            page, PDF and CSV. Each project can also have a multiplier, on the
            Projects page.
          </p>
        </div>
        <div className="flex flex-wrap gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Minimum per entry</span>
            <span className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={MAX_MIN_MINUTES}
                step={1}
                value={minMinutes}
                aria-invalid={!valid}
                onChange={(event) => setMinMinutes(event.target.value)}
                className={cn(inputClasses, "h-10 w-24 font-mono")}
              />
              <span className="text-fg-muted text-sm">min</span>
            </span>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Round up to</span>
            <select
              value={roundMinutes}
              onChange={(event) => setRoundMinutes(Number(event.target.value))}
              className={cn(inputClasses, "h-10 w-40 cursor-pointer")}
            >
              {ROUND_STEPS.map((step) => (
                <option key={step} value={step}>
                  {step ? `${step} min` : "No rounding"}
                </option>
              ))}
            </select>
          </label>
        </div>
        <ul className="text-fg-muted flex flex-col gap-1 text-sm">
          {EXAMPLE_MINUTES.map((minutes) => (
            <li key={minutes}>
              A {minutes} min entry is billed as{" "}
              <span className="text-fg font-mono tabular-nums">
                {formatHours(ruledMs(minutes * 60_000, next))}
              </span>
              , times the project's multiplier.
            </li>
          ))}
        </ul>
        <div>
          <Button
            type="submit"
            variant="primary"
            disabled={!valid || save.isPending}
          >
            Save
          </Button>
        </div>
      </form>
    </>
  );
}
