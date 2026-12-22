import type { PersonData } from "~/features/entries/group-data";
import { useState } from "react";
import { Button, cn, ConfirmButton, inputClasses } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { Link2, X } from "lucide-react";
import { toast } from "sonner";
import { useRefresh } from "~/features/groups/components/use-refresh";
import { useTRPC } from "~/platform/trpc-client";

type Member = { userId: string; name: string; email: string };

export function PersonRow({
  groupId,
  person,
  members,
  takenUserIds,
}: {
  groupId: string;
  person: PersonData;
  members: Member[];
  takenUserIds: Set<string>;
}) {
  const trpc = useTRPC();
  const refresh = useRefresh(groupId);
  const [name, setName] = useState(person.name);
  const update = useMutation(
    trpc.groups.updatePerson.mutationOptions({
      onSuccess: () => refresh(),
      onError: (error) => {
        setName(person.name);
        toast.error(error.message);
      },
    }),
  );
  const resend = useMutation(
    trpc.groups.resendInvite.mutationOptions({
      onSuccess: () => toast.success(`Invite sent again to ${person.email}.`),
      onError: (error) => toast.error(error.message),
    }),
  );
  const share = useMutation(
    trpc.invites.makeLink.mutationOptions({
      onSuccess: async ({ url }) => {
        const description = `${person.name} can join with it once, within 7 days.`;
        await navigator.clipboard.writeText(url).then(
          () => toast.success("Invite link copied", { description }),
          () => toast(url, { description, duration: 30_000 }),
        );
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.groups.removePerson.mutationOptions({
      onSuccess: () => refresh(),
      onError: (error) => toast.error(error.message),
    }),
  );

  function saveName() {
    const value = name.trim();
    if (!value) return setName(person.name);
    if (value !== person.name)
      update.mutate({ personId: person.id, name: value });
  }

  return (
    <li className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
      <input
        value={name}
        onChange={(event) => setName(event.target.value)}
        onBlur={saveName}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            saveName();
          }
        }}
        aria-label="Name"
        maxLength={80}
        className={cn(inputClasses, "h-9")}
      />
      {person.email && !person.userId ? (
        <div className="flex min-w-0 items-center justify-between gap-2 px-1">
          <span className="text-fg-muted truncate text-sm" title={person.email}>
            Invited: {person.email}
          </span>
          <Button
            variant="ghost"
            size="sm"
            loading={resend.isPending}
            onClick={() => resend.mutate({ personId: person.id })}
          >
            Send again
          </Button>
        </div>
      ) : (
        <select
          value={person.userId ?? ""}
          onChange={(event) =>
            update.mutate({
              personId: person.id,
              userId: event.target.value || null,
            })
          }
          aria-label={`Account of ${person.name}`}
          className={cn(inputClasses, "h-9")}
        >
          <option value="">Guest, no account</option>
          {members
            .filter(
              (member) =>
                member.userId === person.userId ||
                !takenUserIds.has(member.userId),
            )
            .map((member) => (
              <option key={member.userId} value={member.userId}>
                {member.name.trim() || member.email}
              </option>
            ))}
        </select>
      )}
      <div className="flex w-16 justify-end">
        {person.userId ? null : (
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Copy an invite link for ${person.name}`}
            title="Copy an invite link"
            loading={share.isPending}
            onClick={() => share.mutate({ personId: person.id })}
          >
            <Link2 />
          </Button>
        )}
        <ConfirmButton
          variant="ghost"
          size="icon"
          aria-label={`Remove ${person.name}`}
          confirmLabel={<X />}
          loading={remove.isPending}
          onConfirm={() => remove.mutate({ personId: person.id })}
        >
          <X />
        </ConfirmButton>
      </div>
    </li>
  );
}
