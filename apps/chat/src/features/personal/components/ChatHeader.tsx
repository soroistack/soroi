import type { ChannelData } from "~/features/channels/components/use-channel";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Info } from "lucide-react";
import { CallButton } from "~/features/calls/components/CallButton";
import { meetRuns } from "~/features/calls/meet-runs";
import { useMembers } from "~/features/members/components/use-members";
import { ChatAvatar } from "~/features/personal/components/ChatAvatar";
import { GroupDialog } from "~/features/personal/components/GroupDialog";
import { PersonDialog } from "~/features/personal/components/PersonDialog";
import { useSession } from "~/features/session/components/use-session";

const iconButton =
  "rounded-control text-fg-subtle hover:bg-raised hover:text-fg grid size-9 shrink-0 cursor-pointer place-items-center transition-colors";

export function ChatHeader({ chat }: { chat: ChannelData }) {
  const session = useSession();
  const { nameOf } = useMembers();
  const [open, setOpen] = useState(false);
  const group = chat.kind === "group";
  const name = group ? chat.name : nameOf(chat.people[0]);
  const alone = chat.people[0] === session.user.id;
  return (
    <div className="bg-surface flex h-16 shrink-0 items-center gap-1 px-3 sm:px-4">
      <Link
        to="/personal"
        aria-label="All chats"
        className={`${iconButton} -ml-1 md:hidden`}
      >
        <ArrowLeft className="size-5" />
      </Link>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-control hover:bg-raised/60 -ml-1 flex min-w-0 cursor-pointer items-center gap-3 px-1.5 py-1 text-left transition-colors"
      >
        <ChatAvatar chat={chat} className="size-10 text-sm" />
        <span className="flex min-w-0 flex-col">
          <h1 className="truncate font-semibold">{name}</h1>
          {group ? (
            <span className="text-fg-muted text-caption truncate">
              {alone
                ? "Only you"
                : ["You", ...chat.people.map(nameOf)].join(", ")}
            </span>
          ) : null}
        </span>
      </button>
      <span className="flex-1" />
      {meetRuns && !alone && !chat.blocked ? (
        <CallButton channelId={chat.id} />
      ) : null}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`About ${name}`}
        title={`About ${name}`}
        className={iconButton}
      >
        <Info className="size-4" />
      </button>
      {open && group ? (
        <GroupDialog group={chat} onClose={() => setOpen(false)} />
      ) : null}
      {open && !group ? (
        <PersonDialog chat={chat} onClose={() => setOpen(false)} />
      ) : null}
    </div>
  );
}
