import type { ConversationView } from "~/features/conversations/server/service";
import { Avatar, cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { ChannelIcon } from "~/features/channels/components/ChannelIcon";
import { shortStamp } from "~/features/clock/format";
import { customerName } from "~/features/conversations/components/customer-name";
import { useMembers } from "~/features/members/components/use-members";
import { useSession } from "~/features/session/components/use-session";

export function ConversationRow({
  item,
  active,
}: {
  item: ConversationView;
  active: boolean;
}) {
  const session = useSession();
  const { memberOf } = useMembers();
  const assignee = item.assigneeId ? memberOf(item.assigneeId) : null;
  const waiting = item.waiting && item.status === "open";
  return (
    <Link
      to="/inbox/$number"
      params={{ number: item.number }}
      search={(prev) => prev}
      className={cn(
        "rounded-control flex flex-col gap-1 px-3 py-2.5 transition-colors",
        active ? "bg-raised" : "hover:bg-raised/60",
      )}
    >
      <div className="flex items-center gap-2">
        {waiting ? (
          <span
            className="bg-plasma size-2 shrink-0 rounded-full"
            title="Waiting for an answer"
          />
        ) : null}
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-sm",
            waiting ? "text-fg font-semibold" : "text-fg",
          )}
        >
          {customerName(item)}
        </span>
        <span className="text-fg-subtle text-2xs shrink-0 font-mono">
          {shortStamp(item.lastMessageAt, session.timeZone)}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <ChannelIcon channel={item.channel} className="text-fg-subtle" />
        <span className="text-fg-muted min-w-0 flex-1 truncate text-sm">
          <span className="text-fg-subtle font-mono">#{item.number}</span>{" "}
          {item.subject}
        </span>
        {assignee ? (
          <Avatar
            name={assignee.name || null}
            email={assignee.email}
            color={assignee.color}
            className="size-5"
          />
        ) : null}
      </div>
      <p className="text-fg-subtle line-clamp-1 text-sm">{item.preview}</p>
    </Link>
  );
}
