import type { MessageView } from "~/features/messages/server/service";
import { timeLabel } from "~/features/clock/format";
import { rasmus } from "~/features/landing/demo-messages";
import { useMembers } from "~/features/members/components/use-members";
import { AuthorAvatar } from "~/features/messages/components/AuthorAvatar";
import { mentionedIds } from "~/features/messages/mentions";

// The message that names Rasmus. It looks like the others, and a thread leaves from the name.
export function HeroMention({ message }: { message: MessageView }) {
  const { nameOf } = useMembers();
  const [named] = mentionedIds(message.body);
  const [before, after] = message.body.split(`<@${named}>`);
  return (
    <div className="flex gap-3 px-4 pt-2 pb-0.5">
      <AuthorAvatar message={message} />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-semibold">
            {nameOf(message.authorId)}
          </span>
          <span className="text-fg-subtle text-2xs tabular-nums">
            {timeLabel(message.createdAt, "UTC")}
          </span>
        </div>
        <p className="text-sm leading-6">
          {before}
          <span
            data-link={rasmus.userId}
            className="rounded-chip bg-accent/10 text-accent inline-block px-0.5 font-medium whitespace-nowrap"
          >
            @{nameOf(named)}
          </span>
          {after}
        </p>
      </div>
    </div>
  );
}
