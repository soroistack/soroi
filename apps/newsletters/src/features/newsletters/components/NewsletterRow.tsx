import type { NewsletterItem } from "~/features/newsletters/server/service";
import { Link } from "@tanstack/react-router";
import { useDay, useMoment } from "~/features/clock/use-moment";

export function NewsletterRow({ item }: { item: NewsletterItem }) {
  const moment = useMoment();
  const day = useDay();
  const { total = 0, underway = 0, delivered = 0 } = item.results ?? {};
  const state = {
    draft: "Draft",
    scheduled: item.scheduledAt ? `Goes out ${moment(item.scheduledAt)}` : "",
    sending: `Sending, ${total - underway} of ${total}`,
    paused: `Paused, ${total - underway} of ${total}`,
    sent: item.startedAt
      ? `${day(item.startedAt)}, ${delivered} of ${total} delivered`
      : "",
  }[item.status];
  return (
    <li>
      <Link
        to="/newsletters/$newsletterId"
        params={{ newsletterId: item.id }}
        className="hover:bg-raised/70 rounded-control flex flex-col gap-x-6 px-3 py-3 transition-colors sm:flex-row sm:justify-between"
      >
        <span className="min-w-0 truncate font-medium">
          {item.subject || "No subject yet"}
        </span>
        <span className="text-fg-muted shrink-0 text-sm leading-6 tabular-nums">
          {state}
        </span>
      </Link>
    </li>
  );
}
