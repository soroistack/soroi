import { cn } from "@soroi/ui";
import { NotoEmoji } from "~/features/emojis/components/NotoEmoji";
import { useEmojis } from "~/features/emojis/components/use-emojis";
import { customName, emojiUrl } from "~/features/emojis/emoji-name";

const sizes = {
  sm: "size-4",
  md: "size-5.5 -my-0.5",
  lg: "size-8",
};

// One emoji: a character, or a workspace image for ":name:". A deleted workspace emoji shows its :name:.
export function EmojiGlyph({
  emoji,
  size = "md",
}: {
  emoji: string;
  size?: keyof typeof sizes;
}) {
  const { emojiOf } = useEmojis();
  const name = customName(emoji);
  if (!name) return <NotoEmoji emoji={emoji} className={sizes[size]} />;
  const found = emojiOf(name);
  if (!found) return <span>{emoji}</span>;
  return (
    <img
      src={emojiUrl(found)}
      alt={emoji}
      title={emoji}
      loading="lazy"
      className={cn("inline-block object-contain align-middle", sizes[size])}
    />
  );
}
