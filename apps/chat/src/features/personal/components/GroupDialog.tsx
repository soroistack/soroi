import type { ChannelData } from "~/features/channels/components/use-channel";
import { useState } from "react";
import { Avatar, Button, ConfirmButton, Modal, TextField } from "@soroi/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { ContactPicker } from "~/features/personal/components/ContactPicker";
import { usePersonalChange } from "~/features/personal/components/use-personal-change";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

export function GroupDialog({
  group,
  onClose,
}: {
  group: ChannelData;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const session = useSession();
  const { refresh, onError } = usePersonalChange();
  const [name, setName] = useState(group.name ?? "");
  const [picked, setPicked] = useState<string[]>([]);
  const { data } = useQuery(
    trpc.personal.groups.people.queryOptions({ channelId: group.id }),
  );
  const blocked = useQuery(trpc.personal.blocks.list.queryOptions());
  const rename = useMutation(
    trpc.personal.groups.rename.mutationOptions({
      onSuccess: refresh,
      onError,
    }),
  );
  const invite = useMutation(
    trpc.personal.groups.invite.mutationOptions({
      onSuccess: async () => {
        setPicked([]);
        await refresh();
      },
      onError,
    }),
  );
  const block = useMutation(
    trpc.personal.blocks.add.mutationOptions({
      onSuccess: async () => {
        toast.success("Blocked. You both stay in the group.");
        await refresh();
      },
      onError,
    }),
  );
  const leave = useMutation(
    trpc.personal.groups.leave.mutationOptions({
      onSuccess: async () => {
        await navigate({ to: "/personal" });
        await refresh();
      },
      onError,
    }),
  );
  const people = data
    ? [
        ...data.members.map((person) => ({ ...person, invited: false })),
        ...data.invited.map((person) => ({ ...person, invited: true })),
      ]
    : [];
  const isBlocked = (userId: string) =>
    blocked.data?.some((person) => person.userId === userId) ?? false;

  return (
    <Modal title={group.name ?? "Group"} onClose={onClose}>
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          rename.mutate({ channelId: group.id, name });
        }}
      >
        <TextField
          label="Name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={80}
          className="flex-1"
        />
        <Button
          type="submit"
          disabled={!name.trim() || name.trim() === group.name}
          loading={rename.isPending}
        >
          Save
        </Button>
      </form>
      <section className="flex flex-col gap-1.5">
        <h3 className="text-sm font-medium">People</h3>
        <ul className="flex flex-col">
          {people.map((person) => (
            <li
              key={person.userId}
              className="flex h-10 items-center gap-3 text-sm"
            >
              <Avatar
                name={person.name}
                email={null}
                color={person.color}
                className="size-6"
              />
              <span className="min-w-0 flex-1 truncate">
                {person.name}
                {person.userId === session.user.id ? (
                  <span className="text-fg-subtle"> (you)</span>
                ) : null}
              </span>
              {person.invited ? (
                <span className="text-fg-subtle text-caption">Invited</span>
              ) : person.userId === session.user.id ? null : isBlocked(
                  person.userId,
                ) ? (
                <span className="text-fg-subtle text-caption">Blocked</span>
              ) : (
                <ConfirmButton
                  size="sm"
                  variant="ghost"
                  confirmLabel="Block"
                  aria-label={`Block ${person.name}`}
                  onConfirm={() => block.mutate({ userId: person.userId })}
                >
                  Block
                </ConfirmButton>
              )}
            </li>
          ))}
        </ul>
      </section>
      {data ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Invite people</h3>
          <ContactPicker
            picked={picked}
            onChange={setPicked}
            except={people.map((person) => person.userId)}
          />
          {picked.length ? (
            <div className="flex items-center justify-between gap-4">
              <p className="text-fg-subtle text-caption">
                New people can read the earlier messages.
              </p>
              <Button
                variant="primary"
                size="sm"
                loading={invite.isPending}
                onClick={() =>
                  invite.mutate({ channelId: group.id, userIds: picked })
                }
              >
                Invite
              </Button>
            </div>
          ) : null}
        </section>
      ) : null}
      <div className="bg-raised/60 rounded-control flex items-center justify-between gap-4 p-4">
        <p className="text-fg-muted text-sm">
          After you leave, you cannot read the group any more. Your messages
          stay for the others.
        </p>
        <ConfirmButton
          size="sm"
          confirmLabel="Leave it"
          loading={leave.isPending}
          onConfirm={() => leave.mutate({ channelId: group.id })}
        >
          Leave
        </ConfirmButton>
      </div>
    </Modal>
  );
}
