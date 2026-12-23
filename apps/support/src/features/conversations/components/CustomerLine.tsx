import type { ConversationView } from "~/features/conversations/server/service";
import {
  CHANNEL_NAMES,
  isChannelKind,
} from "~/features/channels/channel-kinds";
import { ChannelIcon } from "~/features/channels/components/ChannelIcon";
import { customerName } from "~/features/conversations/components/customer-name";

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
  const { channel, customerHandle } = conversation;
  if (isChannelKind(channel)) {
    const name = customerName(conversation);
    return (
      <p className="text-fg-muted flex min-w-0 items-center gap-1.5 text-sm">
        <ChannelIcon channel={channel} className="text-fg-subtle" />
        <span className="truncate">
          {name}
          {customerHandle && customerHandle !== name
            ? `, ${customerHandle}`
            : ""}{" "}
          on {CHANNEL_NAMES[channel]}
        </span>
      </p>
    );
  }
  return (
    <p className="text-fg-muted flex min-w-0 items-center gap-1.5 truncate text-sm">
      <ChannelIcon channel={channel} className="text-fg-subtle" />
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
