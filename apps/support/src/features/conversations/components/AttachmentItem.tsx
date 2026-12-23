import type { MessageView } from "~/features/conversations/server/service";
import { FileText, Link2 } from "lucide-react";
import { ATTACHMENT_LABELS } from "~/features/channels/channel-kinds";

export function AttachmentItem({
  item,
}: {
  item: MessageView["attachments"][number];
}) {
  const label = item.name || ATTACHMENT_LABELS[item.type];
  if (!item.url) return <p className="text-fg-muted text-sm italic">{label}</p>;
  switch (item.type) {
    case "image":
      return (
        <a href={item.url} target="_blank" rel="noreferrer">
          <img
            src={item.url}
            alt={label}
            className="rounded-control bg-raised max-h-80 max-w-full object-contain"
          />
        </a>
      );
    case "video":
      return (
        <video
          src={item.url}
          controls
          preload="metadata"
          aria-label={label}
          className="rounded-control max-h-80 max-w-full"
        />
      );
    case "audio":
      return (
        <audio
          src={item.url}
          controls
          preload="metadata"
          aria-label={label}
          className="max-w-full"
        />
      );
  }
  const Icon = item.type === "link" ? Link2 : FileText;
  return (
    <a
      href={item.url}
      target="_blank"
      rel="noreferrer"
      className="bg-raised hover:bg-raised/60 rounded-control inline-flex max-w-full items-center gap-2 px-3 py-2 text-sm transition-colors"
    >
      <Icon className="text-fg-muted size-4 shrink-0" />
      <span className="truncate">{label}</span>
    </a>
  );
}
