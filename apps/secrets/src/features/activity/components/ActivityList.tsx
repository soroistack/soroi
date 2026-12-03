import type { ActivityEntry } from "~/features/activity/activity-types";
import { Avatar } from "@soroi/ui";
import { describeActivity } from "~/features/activity/describe-activity";
import { formatRelative } from "~/ui/format-relative";
import { formatTime } from "~/ui/format-time";
import { personName } from "~/ui/person-name";

const READS = new Set([
  "secret.reveal",
  "secret.copy",
  "secret.agent_reveal",
  "secret.export",
  "share.open",
]);

export function ActivityList({
  rows,
  now,
  showProject = true,
}: {
  rows: ActivityEntry[];
  now: Date;
  showProject?: boolean;
}) {
  if (rows.length === 0) {
    return <p className="text-fg-muted text-sm">Nothing happened yet.</p>;
  }
  return (
    <ol className="rounded-panel border-line bg-surface flex flex-col border">
      {rows.map((row) => (
        <li
          key={row.id}
          className="border-line flex items-center gap-3 border-b px-4 py-2.5 text-sm last:border-b-0"
        >
          <Avatar
            name={row.actorName}
            email={row.actorEmail ?? (row.actorId ? null : "Link")}
            color={row.actorColor}
          />
          <p className="min-w-0 flex-1">
            <span className="font-medium">
              {row.actorId
                ? personName({ name: row.actorName, email: row.actorEmail })
                : "Someone with the link"}
            </span>{" "}
            <span
              className={READS.has(row.action) ? "text-fg-muted" : undefined}
            >
              {describeActivity(row)}
            </span>
            {showProject &&
            row.projectName &&
            !row.action.startsWith("access.") &&
            !row.action.startsWith("project.") ? (
              <span className="text-fg-subtle"> in {row.projectName}</span>
            ) : null}
          </p>
          <time
            dateTime={row.at.toISOString()}
            title={`${formatTime(row.at)}${row.ip ? `, from ${row.ip}` : ""}`}
            className="text-fg-subtle text-caption shrink-0"
          >
            {formatRelative(row.at, now)}
          </time>
        </li>
      ))}
    </ol>
  );
}
