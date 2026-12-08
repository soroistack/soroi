import { useState } from "react";
import { Button, ConfirmButton, PageHeader } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Pause, Pencil, Play, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { DayBars } from "~/features/history/components/DayBars";
import { ResponseChart } from "~/features/history/components/ResponseChart";
import { formatUptime } from "~/features/history/days";
import { IncidentList } from "~/features/incidents/components/IncidentList";
import { CheckList } from "~/features/monitors/components/CheckList";
import { MonitorDialog } from "~/features/monitors/components/MonitorDialog";
import { LIVE_MS } from "~/features/monitors/components/MonitorsPage";
import { StateMark } from "~/features/monitors/components/StateMark";
import { intervalLabel } from "~/features/monitors/monitor-input";
import { useZone } from "~/features/session/components/use-zone";
import { dateTime } from "~/features/time/format";
import { useTRPC } from "~/platform/trpc-client";

export function MonitorPage({ monitorId }: { monitorId: string }) {
  const trpc = useTRPC();
  const zone = useZone();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: item } = useSuspenseQuery({
    ...trpc.monitors.get.queryOptions({ id: monitorId }),
    refetchInterval: LIVE_MS,
  });
  const { data: incidents } = useSuspenseQuery(
    trpc.incidents.list.queryOptions({ monitorId }),
  );
  const [editing, setEditing] = useState(false);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.monitors.pathKey() });
  const onError = (error: { message: string }) => toast.error(error.message);
  const checkNow = useMutation(
    trpc.monitors.checkNow.mutationOptions({
      onError,
      onSuccess: async (result) => {
        await refresh();
        if (result.error) toast.error(result.error);
        else toast.success("The check passed.");
      },
    }),
  );
  const pause = useMutation(
    trpc.monitors.setPaused.mutationOptions({ onError, onSuccess: refresh }),
  );
  const remove = useMutation(
    trpc.monitors.remove.mutationOptions({
      onError,
      onSuccess: async () => {
        await refresh();
        void navigate({ to: "/" });
      },
    }),
  );

  const stats = [
    ["24 hours", item.uptimes.day],
    ["7 days", item.uptimes.week],
    ["30 days", item.uptimes.month],
    ["90 days", item.uptimes.quarter],
  ] as const;

  return (
    <>
      <Link
        to="/"
        className="text-fg-muted hover:text-fg text-caption -mb-4 inline-flex w-fit items-center gap-1.5"
      >
        <ArrowLeft className="size-3.5" />
        Monitors
      </Link>
      <PageHeader
        title={item.name}
        description={
          <span className="flex flex-col gap-1">
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="hover:text-fg font-mono text-sm break-all"
            >
              {item.url}
            </a>
            <span className="text-fg-subtle text-caption">
              Every {intervalLabel(item.intervalSeconds)}
              {item.expectedStatus
                ? `, expects ${item.expectedStatus}`
                : ", expects 2xx"}
              {item.keyword ? `, must contain "${item.keyword}"` : ""}
              {`, slow after ${item.slowMs} ms`}
            </span>
          </span>
        }
        actions={
          <>
            <Button
              size="sm"
              onClick={() => checkNow.mutate({ id: item.id })}
              loading={checkNow.isPending}
            >
              {checkNow.isPending ? null : <RefreshCw />}
              Check now
            </Button>
            <Button
              size="sm"
              onClick={() =>
                pause.mutate({ id: item.id, paused: !item.paused })
              }
              disabled={pause.isPending}
            >
              {item.paused ? <Play /> : <Pause />}
              {item.paused ? "Resume" : "Pause"}
            </Button>
            <Button size="sm" onClick={() => setEditing(true)}>
              <Pencil />
              Edit
            </Button>
          </>
        }
      />

      <section className="rounded-panel bg-surface/70 flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <StateMark
            state={item.state}
            paused={item.paused}
            className="text-base"
          />
          <span className="text-fg-muted text-caption">
            {item.paused
              ? "Checks are paused."
              : item.lastCheckedAt
                ? `Since ${dateTime(item.stateSince, zone)}. Last check ${dateTime(item.lastCheckedAt, zone)}.`
                : "Waiting for the first check."}
          </span>
        </div>
        {item.lastError && !item.paused && item.checkState !== "operational" ? (
          <p className="rounded-control bg-state-down/10 text-fg px-3 py-2 text-sm">
            {item.lastError}
          </p>
        ) : null}
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          {stats.map(([label, value]) => (
            <div key={label} className="flex flex-col gap-0.5">
              <dt className="text-fg-subtle text-caption">Uptime {label}</dt>
              <dd className="font-display text-xl font-medium tabular-nums">
                {formatUptime(value)}
              </dd>
            </div>
          ))}
        </dl>
        <DayBars bars={item.bars} labels />
      </section>

      <section className="rounded-panel bg-surface/70 p-5 sm:p-6">
        <ResponseChart series={item.series} slowMs={item.slowMs} zone={zone} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-lg font-medium tracking-tight">
          Last checks
        </h2>
        <CheckList checks={item.recent} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-lg font-medium tracking-tight">
          Incidents
        </h2>
        {incidents.length === 0 ? (
          <p className="text-fg-muted">
            No incidents or maintenance for this monitor.
          </p>
        ) : (
          <IncidentList items={incidents} />
        )}
      </section>

      <div className="flex justify-end">
        <ConfirmButton
          size="sm"
          variant="ghost"
          confirmLabel="Delete monitor and its history"
          onConfirm={() => remove.mutate({ id: item.id })}
          loading={remove.isPending}
        >
          Delete monitor
        </ConfirmButton>
      </div>

      {editing ? (
        <MonitorDialog
          monitorId={item.id}
          initial={{
            name: item.name,
            url: item.url,
            intervalSeconds: item.intervalSeconds,
            expectedStatus: item.expectedStatus,
            keyword: item.keyword,
            slowMs: item.slowMs,
          }}
          onClose={() => setEditing(false)}
        />
      ) : null}
    </>
  );
}
