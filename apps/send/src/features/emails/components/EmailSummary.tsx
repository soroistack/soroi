import type { EmailListItem } from "~/features/emails/server/service";
import { StatusChip } from "~/features/emails/components/StatusChip";

// What a row of the log shows. The landing page uses it without the link.
export function EmailSummary({
  item,
  time,
}: {
  item: Pick<EmailListItem, "to" | "subject" | "status" | "createdAt">;
  time: string;
}) {
  return (
    <span className="@container block">
      <span className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 @2xl:grid-cols-[1fr_1.4fr_7rem_7rem]">
        <span className="truncate text-sm font-medium">
          {item.to.join(", ")}
        </span>
        <span className="text-fg-muted order-3 truncate text-sm @2xl:order-none">
          {item.subject}
        </span>
        <span className="justify-self-end @2xl:justify-self-start">
          <StatusChip status={item.status} />
        </span>
        <time
          dateTime={item.createdAt.toISOString()}
          className="text-caption text-fg-subtle order-4 text-right tabular-nums @2xl:order-none"
        >
          {time}
        </time>
      </span>
    </span>
  );
}
