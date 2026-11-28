import type { HistoryRow } from "~/features/translations/translation-types";
import { HistoryGroup } from "~/features/translations/components/HistoryGroup";

// Revisions of one change set sit next to each other, so the message shows once per change.
function groupByChange(history: HistoryRow[]) {
  const groups: { number: number; rows: HistoryRow[] }[] = [];
  for (const row of history) {
    const last = groups.at(-1);
    if (last?.number === row.changeNumber) last.rows.push(row);
    else groups.push({ number: row.changeNumber, rows: [row] });
  }
  return groups;
}

export function KeyHistory({
  slug,
  history,
}: {
  slug: string;
  history: HistoryRow[];
}) {
  if (history.length === 0) {
    return <p className="text-caption text-fg-subtle">No changes yet.</p>;
  }
  return (
    <ol className="flex flex-col">
      {groupByChange(history).map((group) => (
        <HistoryGroup key={group.number} slug={slug} rows={group.rows} />
      ))}
    </ol>
  );
}
