import type { ConversationView } from "~/features/conversations/server/service";
import { Mail, MessageCircle } from "lucide-react";

function hostOf(url: string) {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;
  } catch {
    return url;
  }
}

export function CustomerLine({
  conversation,
}: {
  conversation: ConversationView;
}) {
  const Channel = conversation.channel === "email" ? Mail : MessageCircle;
  return (
    <p className="text-fg-muted flex min-w-0 items-center gap-1.5 truncate text-sm">
      <Channel className="text-fg-subtle size-3.5 shrink-0" />
      <span className="truncate">
        {conversation.customerName ? `${conversation.customerName} ` : ""}
        {conversation.customerEmail ? (
          <a
            href={`mailto:${conversation.customerEmail}`}
            className="hover:text-fg underline-offset-2 hover:underline"
          >
            {conversation.customerEmail}
          </a>
        ) : conversation.customerName ? null : (
          "Visitor without an e-mail"
        )}
        {conversation.pageUrl ? (
          <span className="text-fg-subtle">
            {" "}
            on {hostOf(conversation.pageUrl)}
          </span>
        ) : null}
      </span>
    </p>
  );
}
