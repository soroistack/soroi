import { useState } from "react";
import {
  Button,
  buttonVariants,
  cn,
  inputClasses,
  PageHeader,
} from "@soroi/ui";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Download, FileText, Lock } from "lucide-react";
import { toast } from "sonner";
import { hasRule, ruleText } from "~/features/billing/billing";
import { formatRange } from "~/features/clock/zone";
import { useRefresh } from "~/features/entries/components/use-refresh";
import { LockList } from "~/features/locks/components/LockList";
import { useProjects } from "~/features/projects/components/use-projects";
import { HoursTable } from "~/features/report/components/HoursTable";
import { PeriodPicker } from "~/features/report/components/PeriodPicker";
import { useTRPC } from "~/platform/trpc-client";

// Pick a client and a period, check the hours, download them, then lock the period.
export function ExportPage({
  client,
  from,
  to,
  today,
}: {
  client: string;
  from: string;
  to: string;
  today: string;
}) {
  const trpc = useTRPC();
  const refresh = useRefresh();
  const navigate = useNavigate();
  const { clients } = useProjects();
  const [note, setNote] = useState("");
  const { data: report } = useSuspenseQuery(
    trpc.admin.hours.queryOptions({ client, from, to }),
  );
  const lock = useMutation(
    trpc.admin.lock.mutationOptions({
      onSuccess: async () => {
        setNote("");
        toast.success("Period locked.");
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const file = (format: string) =>
    `/api/export?${new URLSearchParams({ client, from, to, format })}`;
  const lockable = client !== "none";
  const multiplied = report.projects.some((item) => item.billPercent !== 100);
  const billed = hasRule(report.rule) || multiplied;

  return (
    <>
      <PageHeader
        title="Export"
        description="Hours per project for an invoice. Entries count on the day they start."
      />
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={client}
          aria-label="Client"
          onChange={(event) =>
            navigate({
              to: ".",
              search: (prev: Record<string, unknown>) => ({
                ...prev,
                client: event.target.value,
              }),
            })
          }
          className={cn(inputClasses, "h-10 w-56 cursor-pointer")}
        >
          <option value="all">All clients</option>
          {clients.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
          <option value="none">No client (internal)</option>
        </select>
        <PeriodPicker from={from} to={to} today={today} />
      </div>

      <section className="rounded-panel border-line bg-surface flex flex-col overflow-hidden border">
        <header className="border-line flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex flex-col">
            <h2 className="font-display text-lg font-medium tracking-tight">
              {report.client.name}
            </h2>
            <span className="text-fg-muted text-sm">
              {formatRange(report.from, report.to)}
              {report.locked ? " · locked" : ""}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={file("pdf")}
              className={buttonVariants({ variant: "primary", size: "sm" })}
            >
              <FileText /> PDF
            </a>
            <a
              href={file("csv")}
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              <Download /> CSV
            </a>
            <a
              href={file("lines")}
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              <Download /> Every entry
            </a>
          </div>
        </header>
        {report.projects.length ? (
          <div
            className={cn(
              "divide-line grid divide-y",
              report.totalAmount === null
                ? "md:grid-cols-2 md:items-start md:divide-x md:divide-y-0"
                : "xl:grid-cols-[3fr_2fr] xl:items-start xl:divide-x xl:divide-y-0",
            )}
          >
            <HoursTable
              heading="Project"
              rows={report.projects.map((item) => ({
                key: item.id ?? "none",
                name: item.name,
                projectId: item.id,
                ms: item.ms,
                hourlyRate: item.hourlyRate,
                amount: item.amount,
                billedMs: item.billedMs,
              }))}
              totalMs={report.totalMs}
              totalBilledMs={report.totalBilledMs}
              billed={billed}
              totalAmount={report.totalAmount}
            />
            <HoursTable
              heading="Person"
              rows={report.people.map((item) => ({
                key: item.userId,
                name: item.name,
                ms: item.ms,
                billedMs: item.billedMs,
              }))}
              totalMs={report.totalMs}
              totalBilledMs={report.totalBilledMs}
              billed={billed}
            />
          </div>
        ) : (
          <p className="text-fg-muted px-4 py-10 text-center text-sm">
            No hours in this period.
          </p>
        )}
        {billed && report.projects.length ? (
          <p className="border-line text-fg-muted border-t px-4 py-2.5 text-sm">
            Files show billed hours. {ruleText(report.rule)}
            {multiplied ? " Project multipliers apply." : ""}{" "}
            <Link to="/settings" className="text-accent underline">
              Change the rule
            </Link>
          </p>
        ) : null}
        {report.running ? (
          <p className="border-line text-fg-muted border-t px-4 py-2.5 text-sm">
            {report.running === 1
              ? "1 timer still runs in this period. It counts once it stops."
              : `${report.running} timers still run in this period. They count once they stop.`}
          </p>
        ) : null}
      </section>

      {lockable && !report.locked ? (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            lock.mutate({
              clientId: client === "all" ? null : client,
              from,
              to,
              note,
            });
          }}
        >
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Note, like the invoice number"
            maxLength={200}
            aria-label="Note"
            className={cn(inputClasses, "h-10 w-72")}
          />
          <Button type="submit" disabled={lock.isPending}>
            <Lock /> Lock {formatRange(from, to)}
          </Button>
          <span className="text-fg-subtle text-caption basis-full">
            {client === "all"
              ? "Locks every entry in the period, of every client."
              : "Nobody can change these hours afterwards, until you unlock the period."}
          </span>
        </form>
      ) : null}
      <LockList />
    </>
  );
}
