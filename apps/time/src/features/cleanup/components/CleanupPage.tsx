import { useState } from "react";
import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CleanupRow } from "~/features/cleanup/components/CleanupRow";
import { useNow } from "~/features/clock/components/use-now";
import { EntryDialog } from "~/features/entries/components/EntryDialog";
import { PeriodPicker } from "~/features/report/components/PeriodPicker";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

// Entries that look wrong, before the hours go on an invoice.
export function CleanupPage({
  from,
  to,
  today,
}: {
  from: string;
  to: string;
  today: string;
}) {
  const trpc = useTRPC();
  const { timeZone } = useSession();
  const { data } = useSuspenseQuery(
    trpc.admin.cleanup.queryOptions({ from, to }),
  );
  const [openId, setOpenId] = useState<string | null>(null);
  const now = useNow(data.some((item) => item.endedAt === null));
  const open = data.find((item) => item.id === openId) ?? null;
  return (
    <>
      <PageHeader
        title="Clean up"
        description="Overlaps, timers that ran all night, entries without a project and entries under a minute. Fix them here, or ask the person."
      />
      <PeriodPicker from={from} to={to} today={today} />
      {data.length === 0 ? (
        <p className="rounded-panel border-line text-fg-muted border border-dashed px-4 py-10 text-center text-sm">
          Nothing to clean up in this period.
        </p>
      ) : (
        <ul className="rounded-panel border-line bg-surface divide-line divide-y overflow-hidden border">
          {data.map((item) => (
            <CleanupRow
              key={item.id}
              item={item}
              now={now}
              timeZone={timeZone}
              onEdit={() => setOpenId(item.id)}
            />
          ))}
        </ul>
      )}
      {open ? (
        <EntryDialog
          entry={open}
          timeZone={timeZone}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </>
  );
}
