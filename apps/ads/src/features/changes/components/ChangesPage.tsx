import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMonth } from "~/features/budget/components/use-month";
import { ChangeRow } from "~/features/changes/components/ChangeRow";
import { WaitingChanges } from "~/features/changes/components/WaitingChanges";
import { useTRPC } from "~/platform/trpc-client";

export function ChangesPage() {
  const trpc = useTRPC();
  const month = useMonth();
  const { data } = useSuspenseQuery(trpc.changes.list.queryOptions());
  const done = data.filter((change) => change.status !== "proposed");
  return (
    <>
      <PageHeader
        title="Changes"
        description="Every change to a campaign, from the app or from your agent. An agent's change runs only after someone approves it."
      />
      <WaitingChanges />
      <section className="flex flex-col gap-3">
        <h2 className="font-medium">History</h2>
        {done.length === 0 ? (
          <p className="rounded-panel bg-surface text-fg-muted p-6 text-sm">
            No changes yet. Budget changes, pauses and new ads show here.
          </p>
        ) : (
          <ul className="rounded-panel bg-surface divide-line divide-y">
            {done.map((change) => (
              <ChangeRow
                key={change.id}
                change={change}
                currency={month.currency}
              />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
