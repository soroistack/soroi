import type { MessageView } from "~/features/messages/server/service";
import { Avatar } from "@soroi/ui";
import { timeLabel } from "~/features/clock/format";
import { ComposerFace } from "~/features/landing/components/ComposerFace";
import { rasmus } from "~/features/landing/demo-messages";
import { ANSWER_TEXT } from "~/features/landing/hero-script";
import { useMembers } from "~/features/members/components/use-members";
import { AuthorAvatar } from "~/features/messages/components/AuthorAvatar";
import { messagePlainText } from "~/features/messages/message-text";

// What Rasmus sees: the mention in his Activity, and the field he answers in.
export function RasmusCard({
  mention,
  written,
}: {
  mention: MessageView;
  written: number;
}) {
  const { nameOf } = useMembers();
  return (
    <div className="rounded-panel bg-surface shadow-menu flex flex-col gap-3 p-3">
      <p className="flex items-center gap-2.5 px-1 pt-1 text-sm font-semibold">
        <Avatar
          name={rasmus.name}
          email={rasmus.email}
          color={rasmus.color}
          className="size-6"
        />
        {rasmus.name}
      </p>
      <div className="rounded-panel bg-raised/50 flex gap-3 px-3 py-3">
        <AuthorAvatar message={mention} />
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-caption text-fg-muted">
            <span className="text-fg font-semibold">
              {nameOf(mention.authorId)}
            </span>{" "}
            mentioned you in #kitchen{" "}
            <span className="text-fg-subtle whitespace-nowrap">
              · {timeLabel(mention.createdAt, "UTC")}
            </span>
          </p>
          <p className="text-sm leading-6">
            {messagePlainText(mention.body, nameOf)}
          </p>
        </div>
      </div>
      <ComposerFace
        placeholder="Reply in thread"
        text={ANSWER_TEXT.slice(0, written)}
        longest={ANSWER_TEXT}
        tools={<span />}
      />
    </div>
  );
}
