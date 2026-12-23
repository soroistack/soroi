import type { ThreadView } from "~/features/threads/server/service";
import { cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { Archive, Paperclip, Trash2 } from "lucide-react";
import { shortStamp } from "~/features/clock/format";
import { useSession } from "~/features/session/components/use-session";
import { RowAction } from "~/features/threads/components/RowAction";
import { useUpdateThreads } from "~/features/threads/components/use-update-threads";
import { peopleLine } from "~/features/threads/people-line";

export function ThreadRow({
  item,
  active,
  sent,
}: {
  item: ThreadView;
  active: boolean;
  sent: boolean;
}) {
  const { timeZone } = useSession();
  const { move } = useUpdateThreads();
  const unread = item.unread > 0;
  return (
    <div className="group relative">
      <Link
        to="/mail/$threadId"
        params={{ threadId: item.id }}
        search={(prev) => prev}
        className={cn(
          "rounded-control flex flex-col gap-0.5 px-3 py-2.5 transition-colors",
          active ? "bg-raised" : "hover:bg-raised/60",
        )}
      >
        <span className="flex items-center gap-2">
          {unread ? (
            <span className="bg-accent size-2 shrink-0 rounded-full">
              <span className="sr-only">Unread</span>
            </span>
          ) : null}
          <span
            className={cn(
              "min-w-0 truncate text-sm",
              unread && "font-semibold",
            )}
          >
            {peopleLine(item, sent)}
          </span>
          {item.messages > 1 ? (
            <span
              title={`${item.messages} messages`}
              className="text-fg-subtle text-2xs font-mono"
            >
              {item.messages}
            </span>
          ) : null}
          <span className="text-fg-subtle text-2xs ml-auto shrink-0 font-mono transition-opacity md:group-hover:opacity-0 md:group-has-focus-visible:opacity-0">
            {shortStamp(item.at, timeZone)}
          </span>
        </span>
        <span className="flex items-center gap-2">
          <span
            className={cn(
              "min-w-0 flex-1 truncate text-sm",
              unread ? "text-fg" : "text-fg-muted",
            )}
          >
            {item.subject || "No subject"}
          </span>
          {item.hasFiles ? (
            <Paperclip
              aria-label="Has attachments"
              className="text-fg-subtle size-3.5 shrink-0"
            />
          ) : null}
        </span>
        <span className="text-fg-subtle truncate text-sm">{item.preview}</span>
        {item.labels.length > 0 ? (
          <span className="flex flex-wrap gap-1 pt-1">
            {item.labels.map((label) => (
              <span
                key={label.id}
                className="bg-accent/12 text-accent text-2xs rounded-chip max-w-40 truncate px-1.5"
              >
                {label.name}
              </span>
            ))}
          </span>
        ) : null}
      </Link>
      <span className="bg-raised rounded-chip absolute top-1.5 right-1.5 hidden gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-has-focus-visible:opacity-100 md:flex">
        {item.place === "inbox" ? (
          <RowAction
            icon={Archive}
            label="Archive"
            onClick={() => move([item.id], "archive")}
          />
        ) : null}
        {item.place !== "trash" ? (
          <RowAction
            icon={Trash2}
            label="Move to trash"
            onClick={() => move([item.id], "trash")}
          />
        ) : null}
      </span>
    </div>
  );
}
