import type { Message } from "~/features/chat/types";
import { Image } from "expo-image";
import { ServerImage } from "~/features/files/components/ServerImage";
import { Avatar } from "~/features/members/components/Avatar";
import { usePeople } from "~/features/members/use-people";

const SIZE = 36;

export function AuthorAvatar({ message }: { message: Message }) {
  const { memberOf } = usePeople();
  const round = { width: SIZE, height: SIZE, borderRadius: SIZE / 2 };
  // The photo of a Telegram person comes from the Chat server.
  if (message.botIconUrl?.startsWith("/"))
    return <ServerImage path={message.botIconUrl} style={round} />;
  if (message.botIconUrl)
    return <Image source={message.botIconUrl} style={round} />;
  return (
    <Avatar
      size={SIZE}
      person={
        message.botName ? { name: message.botName } : memberOf(message.authorId)
      }
    />
  );
}
