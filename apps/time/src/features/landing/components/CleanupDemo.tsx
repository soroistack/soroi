import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CleanupRow } from "~/features/cleanup/components/CleanupRow";
import { EntryDialog } from "~/features/entries/components/EntryDialog";
import { APRIL, ZONE } from "~/features/landing/demo-hours";
import { useTRPC } from "~/platform/trpc-client";

// The clean-up list of April. Every button does what it does in the app.
export function CleanupDemo() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.admin.cleanup.queryOptions(APRIL));
  const [openId, setOpenId] = useState<string | null>(null);
  const open = data.find((item) => item.id === openId);
  return (
    <div className="time-clean flex flex-col">
      {data.length ? (
        <ul className="rounded-panel bg-surface divide-line divide-y overflow-hidden">
          {data.map((item) => (
            <CleanupRow
              key={item.id}
              item={item}
              now={0}
              timeZone={ZONE}
              onEdit={() => setOpenId(item.id)}
            />
          ))}
        </ul>
      ) : (
        <p className="rounded-panel bg-surface/50 text-fg-muted px-4 py-10 text-center text-sm">
          Nothing to clean up in this period.
        </p>
      )}
      {open ? (
        <EntryDialog
          entry={open}
          timeZone={ZONE}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </div>
  );
}
