import { useQuery } from "@tanstack/react-query";
import { ChangeItem } from "~/features/entries/components/ChangeItem";
import { useTRPC } from "~/platform/trpc-client";

// Who changed the entry and how, oldest first.
export function EntryHistory({
  entryId,
  timeZone,
}: {
  entryId: string;
  timeZone: string;
}) {
  const trpc = useTRPC();
  const history = useQuery(trpc.entries.history.queryOptions({ entryId }));
  if (!history.data?.length) return null;
  return (
    <section className="border-line flex flex-col gap-3 border-t pt-4">
      <h3 className="text-fg-subtle text-caption font-medium">Changes</h3>
      <ul className="flex flex-col gap-3">
        {history.data.map((change) => (
          <ChangeItem key={change.id} change={change} timeZone={timeZone} />
        ))}
      </ul>
    </section>
  );
}
