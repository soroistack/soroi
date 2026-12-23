import type { AnyStatus } from "~/features/incidents/statuses";
import { STATUS_LABELS } from "~/features/incidents/statuses";
import { Markdown } from "~/features/markdown/components/Markdown";
import { dateTime } from "~/features/time/format";

type Update = {
  id: string;
  status: string;
  body: string;
  createdAt: Date;
  author?: string | null;
};

// Newest update first, like other status pages.
export function Timeline({
  updates,
  zone,
}: {
  updates: Update[];
  zone: string;
}) {
  return (
    <ol className="flex flex-col gap-5">
      {updates.map((update) => (
        <li
          key={update.id}
          className="grid gap-x-6 gap-y-1 sm:grid-cols-[9rem_minmax(0,1fr)]"
        >
          <div className="flex flex-col">
            <span className="text-sm font-medium">
              {STATUS_LABELS[update.status as AnyStatus] ?? update.status}
            </span>
            <span className="text-fg-subtle text-caption tabular-nums">
              {dateTime(update.createdAt, zone)}
            </span>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <Markdown text={update.body} className="text-fg-muted" />
            {update.author ? (
              <span className="text-fg-subtle text-caption">
                {update.author}
              </span>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
