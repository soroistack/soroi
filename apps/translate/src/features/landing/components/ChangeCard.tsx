import type { HistoryRow } from "~/features/translations/translation-types";
import { RevisionLine } from "~/features/translations/components/RevisionLine";
import { SOURCE_LABELS } from "~/features/translations/translations";
import { Badge } from "~/ui/Badge";
import { formatTime } from "~/ui/format-time";

// One saved change of a key: the reason, who made it, and each text before and after.
export function ChangeCard({ rows }: { rows: HistoryRow[] }) {
  const first = rows[0];
  if (!first) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="font-medium">{first.message}</p>
      <p className="text-caption text-fg-subtle flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-fg-muted font-mono">#{first.changeNumber}</span>
        <span>{first.authorName}</span>
        <Badge tone={first.source === "web" ? "neutral" : "accent"}>
          {SOURCE_LABELS[first.source]}
        </Badge>
        <time dateTime={first.createdAt.toISOString()}>
          {formatTime(first.createdAt)}
        </time>
      </p>
      <ul className="flex flex-col gap-1.5">
        {rows.map((row) => (
          <RevisionLine key={row.id} revision={row} />
        ))}
      </ul>
    </div>
  );
}
