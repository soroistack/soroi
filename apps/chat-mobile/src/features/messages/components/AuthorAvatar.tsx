import type { Message } from "~/features/chat/types";
import { Image } from "expo-image";
import { Avatar } from "~/features/members/components/Avatar";
import { usePeople } from "~/features/members/use-people";

const SIZE = 36;

export function AuthorAvatar({ message }: { message: Message }) {
  const { memberOf } = usePeople();
  if (message.botIconUrl)
    return (
      <Image
        source={message.botIconUrl}
        style={{ width: SIZE, height: SIZE, borderRadius: SIZE / 2 }}
      />
    );
  return (
    <Avatar
      size={SIZE}
      person={
        message.botName ? { name: message.botName } : memberOf(message.authorId)
      }
    />
  );
}
