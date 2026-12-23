import type { ConversationView } from "~/features/conversations/server/service";
import { cn } from "@soroi/ui";
import { Mail, MessageCircle } from "lucide-react";
import { InstagramIcon } from "~/features/channels/components/InstagramIcon";
import { MessengerIcon } from "~/features/channels/components/MessengerIcon";

const ICONS = {
  chat: MessageCircle,
  email: Mail,
  messenger: MessengerIcon,
  instagram: InstagramIcon,
};

export function ChannelIcon({
  channel,
  className,
}: {
  channel: ConversationView["channel"];
  className?: string;
}) {
  const Icon = ICONS[channel];
  return <Icon className={cn("size-3.5 shrink-0", className)} />;
}
