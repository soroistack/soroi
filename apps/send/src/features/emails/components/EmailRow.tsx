import type { EmailListItem } from "~/features/emails/server/service";
import { Link } from "@tanstack/react-router";
import { useMoment } from "~/features/clock/use-moment";
import { StatusChip } from "~/features/emails/components/StatusChip";

export function EmailRow({ item }: { item: EmailListItem }) {
  const moment = useMoment();
  return (
    <li>
      <Link
        to="/emails/$emailId"
        params={{ emailId: item.id }}
        className="hover:bg-raised/70 rounded-control grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 px-3 py-2.5 transition-colors sm:grid-cols-[1fr_1.4fr_7rem_7rem]"
      >
        <span className="truncate text-sm font-medium">
          {item.to.join(", ")}
        </span>
        <span className="text-fg-muted order-3 truncate text-sm sm:order-none">
          {item.subject}
        </span>
        <span className="justify-self-end sm:justify-self-start">
          <StatusChip status={item.status} />
        </span>
        <time
          dateTime={item.createdAt.toISOString()}
          className="text-caption text-fg-subtle order-4 text-right tabular-nums sm:order-none"
        >
          {moment(item.createdAt)}
        </time>
      </Link>
    </li>
  );
}
