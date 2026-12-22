import type { MessageInline } from "~/features/messages/message-text";
import { cn } from "@soroi/ui";
import { EmojiGlyph } from "~/features/emojis/components/EmojiGlyph";
import { useMembers } from "~/features/members/components/use-members";
import { useSession } from "~/features/session/components/use-session";

// Built with RegExp: the "v" flag is newer than the TypeScript target.
const EMOJI_SPLIT = new RegExp("(\\p{RGI_Emoji})", "v");
const TAGS = { bold: "strong", italic: "em", strike: "s" } as const;

// One line of a message with its marks, links, mentions and emojis.
export function InlineText({
  parts,
  big = false,
}: {
  parts: MessageInline[];
  big?: boolean;
}) {
  const { nameOf } = useMembers();
  const session = useSession();
  const size = big ? "lg" : "md";
  return parts.map((part, index) => {
    if (part.kind === "text")
      return part.text
        .split(EMOJI_SPLIT)
        .map((piece, at) =>
          at % 2 === 1 ? (
            <EmojiGlyph key={`${index}-${at}`} emoji={piece} size={size} />
          ) : (
            piece
          ),
        );
    if (part.kind === "emoji")
      return <EmojiGlyph key={index} emoji={`:${part.name}:`} size={size} />;
    if (part.kind === "mention")
      return (
        <span
          key={index}
          className={cn(
            "rounded-chip px-0.5 font-medium",
            part.userId === session.user.id
              ? "bg-accent/20 text-fg"
              : "bg-accent/10 text-accent",
          )}
        >
          @{nameOf(part.userId)}
        </span>
      );
    if (part.kind === "code") return <code key={index}>{part.text}</code>;
    if (part.kind === "link")
      return (
        <a
          key={index}
          href={part.href}
          title={part.href}
          target="_blank"
          rel="noopener noreferrer"
        >
          <InlineText parts={part.children} />
        </a>
      );
    const Tag = TAGS[part.kind];
    return (
      <Tag key={index}>
        <InlineText parts={part.children} />
      </Tag>
    );
  });
}
