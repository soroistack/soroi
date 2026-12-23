import type { ChannelData } from "~/features/channels/components/use-channel";
import { useState } from "react";
import { Avatar, ConfirmDialog } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Ban, Settings2, Users } from "lucide-react";
import { CallButton } from "~/features/calls/components/CallButton";
import { meetRuns } from "~/features/calls/meet-runs";
import { useMembers } from "~/features/members/components/use-members";
import { GroupDialog } from "~/features/personal/components/GroupDialog";
import { usePersonalChange } from "~/features/personal/components/use-personal-change";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

const iconButton =
  "rounded-control text-fg-subtle hover:bg-raised hover:text-fg grid size-9 shrink-0 cursor-pointer place-items-center transition-colors";

export function PersonalHeader({ channel }: { channel: ChannelData }) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const session = useSession();
  const { memberOf, nameOf } = useMembers();
  const { refresh, onError } = usePersonalChange();
  const [open, setOpen] = useState(false);
  const group = channel.kind === "group";
  const person = memberOf(channel.people[0] ?? "");
  const name = group ? channel.name : nameOf(channel.people[0]);
  const alone = channel.people[0] === session.user.id;
  const block = useMutation(
    trpc.personal.blocks.add.mutationOptions({
      onSuccess: async () => {
        await navigate({ to: "/personal" });
        await refresh();
      },
      onError,
    }),
  );
  return (
    <div className="flex h-14 shrink-0 items-center gap-2 px-4">
      <Link
        to="/personal"
        aria-label="Personal chats"
        className={`${iconButton} -ml-2 md:hidden`}
      >
        <ArrowLeft className="size-4" />
      </Link>
      {group ? (
        <Users className="text-fg-subtle size-5 shrink-0" />
      ) : (
        <Avatar
          name={person?.name ?? null}
          email={null}
          color={person?.color}
        />
      )}
      <div className="flex min-w-0 flex-1 items-baseline gap-3">
        <h1 className="font-display truncate text-base font-medium tracking-tight">
          {name}
        </h1>
        {group ? (
          <p className="text-fg-muted hidden min-w-0 truncate text-sm sm:block">
            {alone
              ? "Only you"
              : ["You", ...channel.people.map(nameOf)].join(", ")}
          </p>
        ) : null}
      </div>
      {meetRuns && !alone && !channel.blocked ? (
        <CallButton channelId={channel.id} />
      ) : null}
      {group ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Group people and settings"
          title="Group people and settings"
          className={iconButton}
        >
          <Settings2 className="size-4" />
        </button>
      ) : channel.blocked === "mine" ? null : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Block ${name}`}
          title={`Block ${name}`}
          className={iconButton}
        >
          <Ban className="size-4" />
        </button>
      )}
      {open && group ? (
        <GroupDialog group={channel} onClose={() => setOpen(false)} />
      ) : null}
      {open && !group ? (
        <ConfirmDialog
          title={`Block ${name}?`}
          confirmLabel="Block"
          onConfirm={() => block.mutate({ userId: channel.people[0]! })}
          onClose={() => setOpen(false)}
        >
          Neither of you can write in this chat, and it leaves your list. You
          get no requests or invites from them. We do not tell them. You can
          unblock them under People and requests.
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
