import type { ChangeRow } from "~/features/entries/server/service";
import { History } from "lucide-react";
import { formatDay, localDate, localTime } from "~/features/clock/zone";
import { describeChange } from "~/features/entries/change-text";
import { useMembers } from "~/features/members/components/use-members";
import { useProjects } from "~/features/projects/components/use-projects";

export function ChangeItem({
  change,
  timeZone,
}: {
  change: ChangeRow;
  timeZone: string;
}) {
  const { nameOf } = useMembers();
  const { projectOf } = useProjects();
  const lines = describeChange(
    change,
    timeZone,
    (id) => projectOf(id)?.name ?? "none",
  );
  return (
    <li className="flex gap-3 text-sm">
      <History className="text-fg-subtle mt-0.5 size-4 shrink-0" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-fg-muted">
          <span className="text-fg font-medium">{nameOf(change.actorId)}</span>{" "}
          <span className="text-fg-subtle text-caption">
            {formatDay(localDate(change.at, timeZone))}{" "}
            {localTime(change.at, timeZone)}
          </span>
        </span>
        {lines.map((line) => (
          <span key={line} className="text-fg-muted break-words">
            {line}
          </span>
        ))}
      </div>
    </li>
  );
}
