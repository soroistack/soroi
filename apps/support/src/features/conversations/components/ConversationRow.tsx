import type { ConversationView } from "~/features/conversations/server/service";
import { cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { shortStamp } from "~/features/clock/format";
import { ConversationSummary } from "~/features/conversations/components/ConversationSummary";
import { useSession } from "~/features/session/components/use-session";

export function ConversationRow({
  item,
  active,
}: {
  item: ConversationView;
  active: boolean;
}) {
  const session = useSession();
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
      <ConversationSummary
        item={item}
        time={shortStamp(item.lastMessageAt, session.timeZone)}
      />
    </Link>
  );
}
