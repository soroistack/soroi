import { Text } from "react-native";
import { useChat } from "~/features/chat/store";
import { WorkspaceEmoji } from "~/features/emojis/components/WorkspaceEmoji";

/** One emoji: a character, or ":name:" of the workspace. A deleted one shows its name. */
export function EmojiGlyph({ emoji, size }: { emoji: string; size: number }) {
  const emojis = useChat((state) => state.emojis);
  const name = /^:(.+):$/.exec(emoji)?.[1];
  const custom = name && emojis.find((item) => item.name === name);
  if (custom)
    return <WorkspaceEmoji id={custom.id} name={custom.name} size={size} />;
  return (
    <Text style={{ fontSize: size, lineHeight: Math.round(size * 1.3) }}>
      {emoji}
    </Text>
  );
}
