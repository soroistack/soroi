import type { PublicIncident } from "~/features/public/server/service";
import { STATUS_LABELS } from "~/features/incidents/statuses";
import { shortDate } from "~/features/time/format";

export function PastIncident({
  item,
  zone,
}: {
  item: PublicIncident;
  zone: string;
}) {
  return (
    <p className="grid grid-cols-[4rem_minmax(0,1fr)_auto] items-baseline gap-x-4">
      <span className="text-fg-subtle text-caption tabular-nums">
        {shortDate(item.startsAt, zone)}
      </span>
      <span>{item.title}</span>
      <span className="text-fg-subtle text-caption">
        {STATUS_LABELS[item.status]}
      </span>
    </p>
  );
}
