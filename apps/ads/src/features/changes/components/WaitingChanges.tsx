import { useSuspenseQuery } from "@tanstack/react-query";
import { WaitingChange } from "~/features/changes/components/WaitingChange";
import { useTRPC } from "~/platform/trpc-client";

// Proposals from agents. Nothing in them runs until a member approves.
export function WaitingChanges() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.changes.waiting.queryOptions());
  if (data.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-baseline gap-2 font-medium">
        Waiting for you
        <span className="text-fg-subtle text-sm font-normal">
          Your agent proposed{" "}
          {data.length === 1 ? "a change" : `${data.length} changes`}. Nothing
          runs until you approve.
        </span>
      </h2>
      <ul className="rounded-panel bg-surface divide-line divide-y">
        {data.map((change) => (
          <WaitingChange key={change.id} change={change} />
        ))}
      </ul>
    </section>
  );
}
