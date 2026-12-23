import type { MessageView } from "~/features/messages/server/service";
import { cn } from "@soroi/ui";
import { SmilePlus } from "lucide-react";
import { EmojiGlyph } from "~/features/emojis/components/EmojiGlyph";
import { EmojiPopover } from "~/features/emojis/components/EmojiPopover";
import { useReaction } from "~/features/emojis/components/use-reaction";
import { useMembers } from "~/features/members/components/use-members";
import { useSession } from "~/features/session/components/use-session";

function names(list: string[]) {
  if (list.length <= 1) return list.join("");
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

export function ReactionBar({ message }: { message: MessageView }) {
  const session = useSession();
  const { nameOf } = useMembers();
  const react = useReaction(message);
  if (!message.reactions.length) return null;
  return (
    <ul
      className="mt-1 flex flex-wrap items-center gap-1"
      aria-label="Reactions"
    >
      {message.reactions.map((reaction) => {
        const mine = reaction.userIds.includes(session.user.id);
        const people = [
          ...(mine ? ["You"] : []),
          ...reaction.userIds
            .filter((id) => id !== session.user.id)
            .map((id) => nameOf(id)),
        ];
        const who = `${names(people)} reacted with ${reaction.emoji}`;
        return (
          <li key={reaction.emoji}>
            <button
              type="button"
              title={who}
              aria-label={`${who}. ${mine ? "Take back" : "React too"}.`}
              aria-pressed={mine}
              onClick={() => react(reaction.emoji, !mine)}
              className={cn(
                "rounded-chip text-caption flex h-7 cursor-pointer items-center gap-1.5 px-2 tabular-nums transition-colors",
                mine
                  ? "bg-accent/20 text-fg hover:bg-accent/30"
                  : "bg-raised/70 text-fg-muted hover:bg-raised hover:text-fg",
              )}
            >
              <EmojiGlyph emoji={reaction.emoji} size="sm" />
              {reaction.userIds.length}
            </button>
          </li>
        );
      })}
      <li>
        <EmojiPopover
          label="Add reaction"
          onPick={(choice) => react(choice.emoji, true)}
          className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid h-7 w-8 cursor-pointer place-items-center"
        >
          <SmilePlus className="size-4" />
        </EmojiPopover>
      </li>
    </ul>
  );
}
