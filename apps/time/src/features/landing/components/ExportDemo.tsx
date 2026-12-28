import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { Download, Lock } from "lucide-react";
import { ROUND_STEPS } from "~/features/billing/billing";
import { formatRange } from "~/features/clock/zone";
import { useRefresh } from "~/features/entries/components/use-refresh";
import {
  APRIL,
  cafe,
  cafeHours,
  plantingPlan,
} from "~/features/landing/demo-hours";
import { cafeReport } from "~/features/landing/demo-report";
import { LockList } from "~/features/locks/components/LockList";
import { HoursTable } from "~/features/report/components/HoursTable";
import { reportFileName, summaryCsv } from "~/features/report/report-csv";
import { useTRPC } from "~/platform/trpc-client";

const entries = [...cafeHours, plantingPlan];

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

// The export of April. The visitor changes the rounding, takes the file and locks the month.
export function ExportDemo() {
  const trpc = useTRPC();
  const refresh = useRefresh();
  const [roundMinutes, setRoundMinutes] = useState(15);
  const [note, setNote] = useState("Invoice 2027-041");
  const { data: locks } = useSuspenseQuery(trpc.admin.locks.queryOptions());
  const lock = useMutation(
    trpc.admin.lock.mutationOptions({ onSuccess: refresh }),
  );
  const locked = locks.length > 0;
  const report = cafeReport(entries, { minMinutes: 0, roundMinutes }, locked);
  return (
    <div className="flex flex-col gap-5">
      <section className="time-export rounded-panel bg-surface overflow-hidden">
        <header className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 pb-2">
          <div className="flex flex-col">
            <h3 className="font-display text-lg font-medium tracking-tight">
              {report.client.name}
            </h3>
            <span className="text-fg-muted text-sm">
              {formatRange(report.from, report.to)}
              {locked ? " · locked" : ""}
            </span>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              download(reportFileName(report, "csv"), summaryCsv(report))
            }
          >
            <Download /> CSV
          </Button>
        </header>
        <label className="flex items-center gap-3 px-4 py-2 text-sm">
          Round each entry up to
          <select
            value={roundMinutes}
            onChange={(event) => setRoundMinutes(Number(event.target.value))}
            className={cn(inputClasses, "h-10 w-36 cursor-pointer")}
          >
            {ROUND_STEPS.map((step) => (
              <option key={step} value={step}>
                {step ? `${step} min` : "No rounding"}
              </option>
            ))}
          </select>
        </label>
        <HoursTable
          heading="Project"
          rows={report.projects.map((item) => ({
            key: item.id!,
            name: item.name,
            projectId: item.id,
            ms: item.ms,
            billedMs: item.billedMs,
            hourlyRate: item.hourlyRate,
            amount: item.amount,
            currency: item.currency,
          }))}
          totalMs={report.totalMs}
          totalBilledMs={report.totalBilledMs}
          billed
          totals={report.totals}
        />
      </section>
      {locked ? (
        <LockList />
      ) : (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            lock.mutate({ clientId: cafe.id, ...APRIL, note });
          }}
        >
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Note, like the invoice number"
            maxLength={200}
            aria-label="Note"
            className={cn(inputClasses, "bg-surface h-10 min-w-48 flex-1")}
          />
          <Button type="submit" disabled={lock.isPending}>
            <Lock /> Lock {formatRange(APRIL.from, APRIL.to)}
          </Button>
        </form>
      )}
    </div>
  );
}
