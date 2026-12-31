import type { GroupData } from "~/features/entries/group-data";
import { useState } from "react";
import {
  Button,
  cn,
  ConfirmButton,
  inputClasses,
  Modal,
  TextField,
  useRetryId,
} from "@soroi/ui";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { inviteMessage } from "~/features/groups/components/invite-message";
import { PersonRow } from "~/features/groups/components/PersonRow";
import { useRefresh } from "~/features/groups/components/use-refresh";
import { CURRENCIES } from "~/features/money/amount";
import { GroupMethodField } from "~/features/payments/components/GroupMethodField";
import { useTRPC } from "~/platform/trpc-client";

export function GroupSettingsDialog({
  group,
  onClose,
}: {
  group: GroupData;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const refresh = useRefresh(group.id);
  const { data: members } = useSuspenseQuery(
    trpc.groups.members.queryOptions(),
  );
  const [name, setName] = useState(group.name);
  const [currency, setCurrency] = useState(group.currency);
  const retry = useRetryId();
  const [newName, setNewName] = useState("");
  const taken = new Set(
    group.people.flatMap((item) => (item.userId ? [item.userId] : [])),
  );

  const update = useMutation(
    trpc.groups.update.mutationOptions({
      onSuccess: () => refresh(),
      onError: (error) => {
        setCurrency(group.currency);
        toast.error(error.message);
      },
    }),
  );
  const add = useMutation(
    trpc.groups.addPerson.mutationOptions({
      onSuccess: async () => {
        setNewName("");
        retry.saved();
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const invite = useMutation(
    trpc.groups.invitePerson.mutationOptions({
      onSuccess: async (result, input) => {
        setNewName("");
        toast.success(inviteMessage(result.invite, input.email));
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.groups.delete.mutationOptions({
      onSuccess: async () => {
        await refresh();
        onClose();
        void navigate({ to: "/" });
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  function addPerson() {
    const value = newName.trim();
    if (!value) return;
    if (value.includes("@")) invite.mutate({ groupId: group.id, email: value });
    else
      add.mutate({
        id: retry.idFor(value),
        groupId: group.id,
        name: value,
      });
  }

  return (
    <Modal title="Group settings" onClose={onClose} wide>
      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <TextField
          label="Name"
          value={name}
          maxLength={120}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => {
            if (name.trim() && name.trim() !== group.name)
              update.mutate({ groupId: group.id, name: name.trim() });
          }}
        />
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Currency</span>
          <select
            value={currency}
            disabled={group.entries.length > 0}
            title={
              group.entries.length > 0
                ? "The currency can change only while the group has no expenses."
                : undefined
            }
            onChange={(event) => {
              const value = event.target.value as (typeof CURRENCIES)[number];
              setCurrency(value);
              update.mutate({ groupId: group.id, currency: value });
            }}
            className={cn(inputClasses, "h-10 pr-8")}
          >
            {CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">People</span>
        <ul className="flex flex-col gap-2">
          {group.people.map((item) => (
            <PersonRow
              key={item.id}
              groupId={group.id}
              person={item}
              members={members}
              takenUserIds={taken}
            />
          ))}
        </ul>
        <div className="flex gap-2">
          <input
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addPerson();
              }
            }}
            placeholder="Add someone by name or e-mail"
            aria-label="Name or e-mail of a new person"
            maxLength={254}
            className={cn(inputClasses, "h-9")}
          />
          <Button
            size="sm"
            className="h-9"
            onClick={addPerson}
            loading={add.isPending || invite.isPending}
          >
            <Plus />
            Add
          </Button>
        </div>
        <p className="text-fg-subtle text-caption">
          With an e-mail the person sees the group and their own balance: an
          account with that e-mail is linked at once, anyone else gets an
          invite. Someone in an expense cannot be removed.
        </p>
      </div>

      {group.people.some((item) => item.isYou) ? (
        <GroupMethodField groupId={group.id} />
      ) : null}

      <div className="border-line flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t pt-4">
        <ConfirmButton
          variant="ghost"
          confirmLabel="Delete group and all expenses"
          loading={remove.isPending}
          onConfirm={() => remove.mutate({ groupId: group.id })}
        >
          <Trash2 />
          Delete group
        </ConfirmButton>
        <Button variant="primary" className="ml-auto" onClick={onClose}>
          Done
        </Button>
      </div>
    </Modal>
  );
}
