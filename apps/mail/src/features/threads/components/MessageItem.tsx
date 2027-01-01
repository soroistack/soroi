import type { MessageView } from "~/features/threads/server/service";
import { Avatar, cn } from "@soroi/ui";
import { ShieldAlert } from "lucide-react";
import { FileList } from "~/features/attachments/components/FileList";
import { shortStamp } from "~/features/clock/format";
import { MailFrame } from "~/features/mail-html/components/MailFrame";
import { useSession } from "~/features/session/components/use-session";
import { MailText } from "~/features/threads/components/MailText";
import { MessagePeople } from "~/features/threads/components/MessagePeople";

export function MessageItem({
  item,
  box,
  open,
  current,
  images,
  onShowImages,
  onToggle,
}: {
  item: MessageView;
  box: number;
  open: boolean;
  current: boolean;
  images: boolean;
  onShowImages: () => void;
  onToggle: () => void;
}) {
  const { timeZone } = useSession();
  const { from } = item.head;
  return (
    <article
      id={`message-${item.id}`}
      aria-current={current || undefined}
      className={cn(
        "rounded-panel transition-colors",
        current && "bg-surface/70",
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="hover:bg-raised/40 rounded-panel flex w-full cursor-pointer items-center gap-3 px-3 py-3 text-left transition-colors sm:px-4"
      >
        <Avatar
          name={from.name || null}
          email={from.address}
          className="size-8 shrink-0"
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm">
            <span className="font-medium">
              {from.name || from.address || "Unknown sender"}
            </span>{" "}
            {from.name ? (
              <span className="text-fg-subtle">{from.address}</span>
            ) : null}
          </span>
          {open ? null : (
            <span className="text-fg-subtle truncate text-sm">
              {item.text.slice(0, 200)}
            </span>
          )}
        </span>
        <span className="text-fg-subtle text-2xs shrink-0 font-mono">
          {shortStamp(item.at, timeZone)}
        </span>
      </button>
      {open ? (
        <div className="flex flex-col gap-3 px-3 pb-5 sm:pr-4 sm:pl-15">
          <MessagePeople head={item.head} />
          {item.senderCheck === "fail" ? (
            <p className="bg-danger/12 rounded-control flex items-start gap-2 px-3 py-2 text-sm">
              <ShieldAlert className="text-danger mt-0.5 size-4 shrink-0" />
              We could not confirm that this mail really comes from{" "}
              {from.address.split("@")[1] || "its sender"}. Be careful with its
              links and files.
            </p>
          ) : null}
          {item.hasHtml ? (
            <MailFrame
              box={box}
              messageId={item.id}
              images={images}
              onShowImages={onShowImages}
            />
          ) : (
            <MailText text={item.text} />
          )}
          <FileList box={box} messageId={item.id} files={item.files} />
        </div>
      ) : null}
    </article>
  );
}
