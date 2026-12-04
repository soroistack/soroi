import { ConfirmButton } from "@soroi/ui";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { formatRange } from "~/features/clock/zone";
import { useRefresh } from "~/features/entries/components/use-refresh";
import { useMembers } from "~/features/members/components/use-members";
import { useTRPC } from "~/platform/trpc-client";

export function LockList() {
  const trpc = useTRPC();
  const refresh = useRefresh();
  const { nameOf } = useMembers();
  const { data } = useSuspenseQuery(trpc.admin.locks.queryOptions());
  const unlock = useMutation(
    trpc.admin.unlock.mutationOptions({
      onSuccess: refresh,
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-lg font-medium tracking-tight">
        Locked periods
      </h2>
      {data.length === 0 ? (
        <p className="text-fg-muted text-sm">
          Nothing is locked yet. Lock a period after you send its invoice, so
          its hours cannot change.
        </p>
      ) : (
        <ul className="rounded-panel border-line bg-surface divide-line divide-y overflow-hidden border">
          {data.map((item) => (
            <li key={item.id} className="flex items-center gap-3 px-4 py-2.5">
              <Lock className="text-fg-subtle size-4 shrink-0" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-medium">
                  {item.clientName ?? "All clients"} ·{" "}
                  {formatRange(item.startDate, item.endDate)}
                </span>
                <span className="text-fg-subtle text-caption">
                  Locked by {nameOf(item.lockedBy)}
                  {item.note ? ` · ${item.note}` : ""}
                </span>
              </div>
              <ConfirmButton
                size="sm"
                variant="ghost"
                onConfirm={() => unlock.mutate({ lockId: item.id })}
                confirmLabel="Unlock now"
              >
                Unlock
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
