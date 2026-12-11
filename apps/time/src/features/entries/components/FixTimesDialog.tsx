import { useState } from "react";
import { Button, cn, inputClasses, Modal } from "@soroi/ui";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { MAX_MIN_MINUTES, ROUND_STEPS } from "~/features/billing/billing";
import { formatHours } from "~/features/clock/duration";
import {
  addDays,
  formatRange,
  formatWeekday,
  localDate,
  localTime,
} from "~/features/clock/zone";
import { useRefresh } from "~/features/entries/components/use-refresh";
import { ProjectLabel } from "~/features/projects/components/ProjectLabel";
import { useTRPC } from "~/platform/trpc-client";

// Makes the person's own short entries of one week longer, so a minimum per task is not lost.
export function FixTimesDialog({
  monday,
  timeZone,
  onClose,
}: {
  monday: string;
  timeZone: string;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const refresh = useRefresh();
  const { data: saved } = useSuspenseQuery(trpc.billing.fixRule.queryOptions());
  const [minMinutes, setMinMinutes] = useState(String(saved.minMinutes));
  const [roundMinutes, setRoundMinutes] = useState(saved.roundMinutes);
  const min = Number(minMinutes);
  const valid = Number.isInteger(min) && min >= 0 && min <= MAX_MIN_MINUTES;
  const rule = { minMinutes: valid ? min : 0, roundMinutes };
  const preview = useQuery({
    ...trpc.entries.fixPreview.queryOptions({ week: monday, rule }),
    enabled: valid,
    placeholderData: keepPreviousData,
  });
  const apply = useMutation(
    trpc.entries.fixTimes.mutationOptions({
      onSuccess: async (result) => {
        toast.success(
          `${result.changed === 1 ? "1 entry" : `${result.changed} entries`} fixed, +${formatHours(result.addedMs)}.`,
        );
        await refresh();
        onClose();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const plan = preview.data;
  const overlaps =
    plan?.changes.filter((item) => item.overlapsNext).length ?? 0;

  return (
    <Modal title="Fix times" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (valid) apply.mutate({ week: monday, rule });
        }}
      >
        <p className="text-fg-muted text-sm">
          Makes your short entries of {formatRange(monday, addDays(monday, 6))}{" "}
          longer. Starts stay, ends move later. Admins see each change in the
          entry's history.
        </p>
        <div className="flex flex-wrap gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Minimum per entry</span>
            <span className="flex items-center gap-2">
              <input
                autoFocus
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
        {plan?.changes.length ? (
          <ul className="rounded-panel bg-raised/50 flex max-h-72 flex-col overflow-y-auto py-1">
            {plan.changes.map((item) => (
              <li
                key={item.entryId}
                className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-0.5 px-3 py-2"
              >
                <span className="truncate text-sm">
                  {item.description || "No description"}
                </span>
                <span className="text-accent font-mono text-sm tabular-nums">
                  +{formatHours(item.addedMs)}
                </span>
                <span className="text-fg-muted flex min-w-0 items-center gap-2 text-xs">
                  <span className="shrink-0">
                    {formatWeekday(localDate(item.startedAt, timeZone))}
                  </span>
                  <ProjectLabel projectId={item.projectId} />
                </span>
                <span className="text-fg-muted font-mono text-xs tabular-nums">
                  {localTime(item.startedAt, timeZone)} to{" "}
                  <span className="line-through">
                    {localTime(item.endedAt, timeZone)}
                  </span>{" "}
                  <span className="text-fg">
                    {localTime(item.newEndedAt, timeZone)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-panel bg-raised/50 text-fg-muted px-3 py-6 text-center text-sm">
            {preview.isFetching && !plan
              ? "Checking your entries…"
              : "Nothing to fix this week."}
          </p>
        )}
        {plan && (overlaps > 0 || plan.locked > 0) ? (
          <ul className="text-fg-muted flex flex-col gap-1 text-sm">
            {overlaps > 0 ? (
              <li>
                {overlaps === 1 ? "1 entry" : `${overlaps} entries`} will run
                into your next entry. Clean up shows them as overlapping.
              </li>
            ) : null}
            {plan.locked > 0 ? (
              <li>
                {plan.locked === 1
                  ? "1 entry is"
                  : `${plan.locked} entries are`}{" "}
                in a locked period and stay as they are.
              </li>
            ) : null}
          </ul>
        ) : null}
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!valid || !plan?.changes.length || apply.isPending}
          >
            {plan?.changes.length
              ? `Add ${formatHours(plan.addedMs)} to ${plan.changes.length === 1 ? "1 entry" : `${plan.changes.length} entries`}`
              : "Fix times"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
