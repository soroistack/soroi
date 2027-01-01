import type { Place } from "~/features/threads/server/schema";
import type { ThreadView } from "~/features/threads/server/service";
import { cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { Archive, Check, Paperclip, Trash2 } from "lucide-react";
import { shortStamp } from "~/features/clock/format";
import { boxName } from "~/features/mailbox/box-name";
import { AddressMark } from "~/features/mailbox/components/AddressMark";
import { useBox } from "~/features/mailbox/components/use-box";
import { useSession } from "~/features/session/components/use-session";
import { RowAction } from "~/features/threads/components/RowAction";
import { peopleLine } from "~/features/threads/people-line";
import { HIDDEN_PLACES } from "~/features/threads/places";

export function ThreadRow({
  item,
  active,
  picked,
  sent,
  onPick,
  onOpen,
  onMove,
}: {
  item: ThreadView;
  active: boolean;
  picked: boolean;
  sent: boolean;
  onPick: () => void;
  onOpen: () => void;
  onMove: (place: Place) => void;
}) {
  const { timeZone } = useSession();
  const box = useBox();
  const unread = item.unread > 0;
  return (
    <li
      id={`row-${item.id}`}
      aria-current={active || undefined}
      className={cn(
        "group rounded-control relative flex items-center transition-colors",
        picked
          ? "bg-raised"
          : unread
            ? "bg-surface hover:bg-raised/60"
            : "hover:bg-raised/60",
        active && "pointer-fine:bg-accent/20",
      )}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={picked}
        aria-label={`Pick ${item.subject || "No subject"}`}
        tabIndex={-1}
        onClick={onPick}
        className="grid size-10 shrink-0 cursor-pointer place-items-center self-start md:self-auto"
      >
        <span
          className={cn(
            "rounded-chip grid size-4 place-items-center transition-colors",
            picked
              ? "bg-accent text-accent-ink"
              : "group-hover:bg-fg-subtle/30",
          )}
        >
          {picked ? (
            <Check className="size-3" />
          ) : unread ? (
            <span className="bg-accent size-2.5 rounded-full">
              <span className="sr-only">Unread</span>
            </span>
          ) : null}
        </span>
      </button>
      <Link
        to="/mail/$box/$threadId"
        params={{ box: boxName(box), threadId: item.id }}
        search={(prev) => prev}
        onClick={onOpen}
        tabIndex={active ? 0 : -1}
        className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 py-2.5 pr-4 text-base outline-none md:flex-nowrap"
      >
        <span
          className={cn(
            "flex min-w-0 flex-1 items-center gap-2 md:w-52 md:flex-none",
            unread ? "font-semibold" : "text-fg-muted",
          )}
        >
          <span className="truncate">{peopleLine(item, sent)}</span>
          {item.messages > 1 ? (
            <span
              title={`${item.messages} messages`}
              className="text-fg-subtle text-2xs shrink-0 font-mono font-normal"
            >
              {item.messages}
            </span>
          ) : null}
        </span>
        <span className="text-fg-subtle order-last flex w-full min-w-0 items-center gap-2 md:order-none md:w-auto md:flex-1">
          <span className="min-w-0 truncate">
            <span
              className={cn(
                "mr-3",
                unread ? "text-fg font-semibold" : "text-fg-muted",
              )}
            >
              {item.subject || "No subject"}
            </span>
            {item.preview}
          </span>
        </span>
        {item.hasDraft ? (
          <span className="text-accent text-caption shrink-0">Draft</span>
        ) : null}
        {item.labels.map((label) => (
          <span
            key={label.id}
            className="bg-accent/12 text-accent text-2xs rounded-chip hidden max-w-32 shrink-0 truncate px-1.5 lg:block"
          >
            {label.name}
          </span>
        ))}
        {item.hasFiles ? (
          <Paperclip
            aria-label="Has attachments"
            className="text-fg-subtle size-3.5 shrink-0"
          />
        ) : null}
        <AddressMark box={item.box} />
        <span
          className={cn(
            "text-2xs shrink-0 text-right font-mono transition-opacity md:min-w-32 md:group-hover:opacity-0",
            unread ? "text-accent font-semibold" : "text-fg-subtle",
          )}
        >
          {shortStamp(item.at, timeZone)}
        </span>
      </Link>
      <span className="absolute right-3 hidden gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 pointer-fine:md:flex">
        {item.place === "inbox" ? (
          <RowAction
            icon={Archive}
            label="Archive"
            onClick={() => onMove("archive")}
          />
        ) : null}
        {HIDDEN_PLACES.includes(item.place) ? null : (
          <RowAction
            icon={Trash2}
            label="Move to the trash"
            onClick={() => onMove("trash")}
          />
        )}
      </span>
    </li>
  );
}
