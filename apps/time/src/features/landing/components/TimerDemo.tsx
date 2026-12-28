import { useState } from "react";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useNow } from "~/features/clock/components/use-now";
import { entryLength } from "~/features/clock/duration";
import { DayGroup } from "~/features/entries/components/DayGroup";
import { EntryDialog } from "~/features/entries/components/EntryDialog";
import { TimerPanel } from "~/features/entries/components/TimerPanel";
import { useRefresh } from "~/features/entries/components/use-refresh";
import { useTRPC } from "~/platform/trpc-client";

// The real timer of the app. It runs on the visitor's own clock.
export function TimerDemo() {
  const trpc = useTRPC();
  const refresh = useRefresh();
  const { data } = useSuspenseQuery(trpc.entries.week.queryOptions({}));
  const [openId, setOpenId] = useState<string | null>(null);
  const now = useNow(data.entries.some((entry) => entry.endedAt === null));
  const start = useMutation(
    trpc.entries.start.mutationOptions({ onSuccess: refresh }),
  );
  const open = data.entries.find((entry) => entry.id === openId);
  return (
    <div className="time-try time-rows flex flex-col gap-4">
      <TimerPanel />
      {data.entries.length ? (
        <DayGroup
          day={data.today}
          today={data.today}
          entries={data.entries}
          totalMs={data.entries.reduce(
            (sum, entry) => sum + entryLength(entry, now),
            0,
          )}
          now={now}
          timeZone={data.timeZone}
          onOpen={(entry) => setOpenId(entry.id)}
          onContinue={({ description, projectId }) =>
            start.mutate({ description, projectId })
          }
        />
      ) : (
        <p className="rounded-panel bg-surface/50 text-fg-muted px-4 py-10 text-center text-sm">
          Your entry lands here.
        </p>
      )}
      {open ? (
        <EntryDialog
          entry={open}
          timeZone={data.timeZone}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </div>
  );
}
