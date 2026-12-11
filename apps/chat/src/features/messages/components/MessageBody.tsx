import { cn } from "@soroi/ui";
import { EmojiGlyph } from "~/features/emojis/components/EmojiGlyph";
import { useEmojis } from "~/features/emojis/components/use-emojis";
import { useMembers } from "~/features/members/components/use-members";
import { parseMessage } from "~/features/messages/message-text";
import { useSession } from "~/features/session/components/use-session";

// Spaces and standard emojis only. Built with RegExp: the "v" flag is newer than the TypeScript target.
const EMOJI_TEXT = new RegExp("^(?:\\p{RGI_Emoji}|\\s)*$", "v");
const EMOJI_SPLIT = new RegExp("(\\p{RGI_Emoji})", "v");
const MAX_BIG = 12;

export function MessageBody({ body }: { body: string }) {
  const { nameOf } = useMembers();
  const { emojiOf } = useEmojis();
  const session = useSession();
  const parts = parseMessage(body);
  // A message of a few emojis and nothing else shows them big.
  const big =
    parts.every((part) =>
      part.kind === "emoji"
        ? emojiOf(part.name) !== null
        : part.kind === "text" && EMOJI_TEXT.test(part.text),
    ) &&
    body.trim().length > 0 &&
    countEmojis(parts) <= MAX_BIG;
  return (
    <div
      className={cn(
        "break-words whitespace-pre-wrap",
        big ? "text-3xl leading-10" : "text-sm leading-6",
      )}
    >
      {parts.map((part, index) => {
        if (part.kind === "text")
          return part.text
            .split(EMOJI_SPLIT)
            .map((piece, at) =>
              at % 2 === 1 ? (
                <EmojiGlyph
                  key={`${index}-${at}`}
                  emoji={piece}
                  size={big ? "lg" : "md"}
                />
              ) : (
                piece
              ),
            );
        if (part.kind === "emoji")
          return emojiOf(part.name) ? (
            <EmojiGlyph
              key={index}
              emoji={`:${part.name}:`}
              size={big ? "lg" : "md"}
            />
          ) : (
            `:${part.name}:`
          );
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
        if (part.kind === "link")
          return (
            <a
              key={index}
              href={part.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent underline decoration-current/30 underline-offset-2 hover:decoration-current"
            >
              {part.text}
            </a>
          );
        if (part.kind === "code")
          return (
            <code
              key={index}
              className="bg-raised rounded-chip text-caption px-1 py-0.5 font-mono"
            >
              {part.text}
            </code>
          );
        return (
          <pre
            key={index}
            className="bg-raised rounded-control text-caption my-1 overflow-x-auto px-3 py-2 font-mono whitespace-pre"
          >
            {part.text}
          </pre>
        );
      })}
    </div>
  );
}

function countEmojis(parts: ReturnType<typeof parseMessage>) {
  const segmenter = new Intl.Segmenter();
  return parts.reduce(
    (sum, part) =>
      sum +
      (part.kind === "emoji"
        ? 1
        : part.kind === "text"
          ? [...segmenter.segment(part.text.replace(/\s/g, ""))].length
          : 0),
    0,
  );
}
