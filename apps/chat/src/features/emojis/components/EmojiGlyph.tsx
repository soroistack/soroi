import { cn } from "@soroi/ui";
import { useEmojis } from "~/features/emojis/components/use-emojis";
import { customName, emojiUrl } from "~/features/emojis/emoji-name";

const sizes = {
  sm: { image: "size-4", text: "text-base" },
  md: { image: "size-5.5 -my-0.5", text: "text-lg" },
  lg: { image: "size-8", text: "text-3xl" },
  picker: { image: "size-6", text: "text-2xl" },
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
  if (!name)
    return (
      <span className={cn("inline-block leading-none", sizes[size].text)}>
        {emoji}
      </span>
    );
  const found = emojiOf(name);
  if (!found) return <span>{emoji}</span>;
  return (
    <img
      src={emojiUrl(found)}
      alt={emoji}
      title={emoji}
      loading="lazy"
      className={cn(
        "inline-block object-contain align-middle",
        sizes[size].image,
      )}
    />
  );
}
