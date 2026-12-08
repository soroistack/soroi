import { useState } from "react";
import { Button, cn, Modal, TextField } from "@soroi/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { PersonAvatar } from "~/features/members/components/PersonAvatar";
import { useTRPC } from "~/platform/trpc-client";

export function NewGroupDialog({ onClose }: { onClose: () => void }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const people = useQuery(trpc.groups.people.queryOptions());
  const create = useMutation(
    trpc.groups.create.mutationOptions({
      onSuccess: async (made) => {
        await queryClient.invalidateQueries(trpc.groups.list.queryFilter());
        onClose();
        void navigate({
          to: "/groups/$groupId",
          params: { groupId: made.id },
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const others = people.data ?? [];

  return (
    <Modal title="New group" onClose={onClose}>
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate({ name, userIds: [...picked] });
        }}
      >
        <TextField
          label="Name"
          autoFocus
          required
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Meme team"
        />
        {others.length ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-sm font-medium">
              Add people you know
            </legend>
            <div className="flex max-h-64 flex-col gap-1 overflow-y-auto">
              {others.map((person) => {
                const on = picked.has(person.userId);
                const label = person.name;
                return (
                  <button
                    key={person.userId}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      const next = new Set(picked);
                      if (on) next.delete(person.userId);
                      else next.add(person.userId);
                      setPicked(next);
                    }}
                    className={cn(
                      "rounded-control flex h-11 cursor-pointer items-center gap-3 px-3 text-left text-sm transition-colors",
                      on ? "bg-accent/18" : "hover:bg-raised",
                    )}
                  >
                    <PersonAvatar person={{ id: person.userId, name: label }} />
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    {on ? <Check className="text-accent size-4" /> : null}
                  </button>
                );
              })}
            </div>
            <p className="text-fg-subtle text-caption">
              Others join with the invite link or an e-mail from the group page.
            </p>
          </fieldset>
        ) : (
          <p className="text-fg-muted text-sm">
            After this you get an invite link to send to your friends.
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!name.trim() || create.isPending}
          >
            Make group
          </Button>
        </div>
      </form>
    </Modal>
  );
}
