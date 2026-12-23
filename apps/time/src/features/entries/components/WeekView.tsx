import type { EntryRow } from "~/features/entries/server/service";
import { useState } from "react";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useNow } from "~/features/clock/components/use-now";
import { entryLength, formatHours } from "~/features/clock/duration";
import { localDate, weekDays } from "~/features/clock/zone";
import { DayGroup } from "~/features/entries/components/DayGroup";
import { EntryDialog } from "~/features/entries/components/EntryDialog";
import { FixTimesButton } from "~/features/entries/components/FixTimesButton";
import { useRefresh } from "~/features/entries/components/use-refresh";
import { WeekChart } from "~/features/entries/components/WeekChart";
import { WeekNav } from "~/features/entries/components/WeekNav";
import { useTRPC } from "~/platform/trpc-client";

// One person's week. On their own week a play button starts an entry again.
export function WeekView({
  week,
  userId,
  own,
}: {
  week?: string;
  userId?: string;
  own: boolean;
}) {
  const trpc = useTRPC();
  const refresh = useRefresh();
  const { data } = useSuspenseQuery(
    trpc.entries.week.queryOptions({ week, userId }),
  );
  const [openId, setOpenId] = useState<string | null>(null);
  const now = useNow(data.entries.some((entry) => entry.endedAt === null));
  const start = useMutation(
    trpc.entries.start.mutationOptions({
      onSuccess: refresh,
      onError: (error) => toast.error(error.message),
    }),
  );

  const days = weekDays(data.monday);
  const byDay = new Map<string, EntryRow[]>();
  for (const entry of data.entries) {
    const day = localDate(entry.startedAt, data.timeZone);
    byDay.set(day, [...(byDay.get(day) ?? []), entry]);
  }
  const totals = days.map((day) =>
    (byDay.get(day) ?? []).reduce(
      (sum, entry) => sum + entryLength(entry, now),
      0,
    ),
  );
  const weekMs = totals.reduce((sum, ms) => sum + ms, 0);
  const open = data.entries.find((entry) => entry.id === openId) ?? null;

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h2 className="font-display text-lg font-medium tracking-tight">
            Week
          </h2>
          <span
            suppressHydrationWarning
            className="text-fg-muted font-mono text-sm tabular-nums"
          >
            {formatHours(weekMs)}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {own ? (
            <FixTimesButton monday={data.monday} timeZone={data.timeZone} />
          ) : null}
          <WeekNav monday={data.monday} today={data.today} />
        </div>
      </div>
      <WeekChart days={days} totals={totals} today={data.today} />
      {data.entries.length === 0 ? (
        <p className="rounded-panel border-line text-fg-muted border border-dashed px-4 py-10 text-center text-sm">
          No hours this week.
        </p>
      ) : (
        [...days]
          .reverse()
          .filter((day) => byDay.has(day))
          .map((day) => (
            <DayGroup
              key={day}
              day={day}
              today={data.today}
              entries={byDay.get(day)!}
              totalMs={totals[days.indexOf(day)] ?? 0}
              now={now}
              timeZone={data.timeZone}
              onOpen={(entry) => setOpenId(entry.id)}
              onContinue={
                own
                  ? (entry) =>
                      start.mutate({
                        description: entry.description,
                        projectId: entry.projectId,
                      })
                  : undefined
              }
            />
          ))
      )}
      {open ? (
        <EntryDialog
          entry={open}
          timeZone={data.timeZone}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </section>
  );
}
