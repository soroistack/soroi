import { useState } from "react";
import {
  Button,
  cn,
  inputClasses,
  Modal,
  TextField,
  useRetryId,
} from "@soroi/ui";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate, useRouteContext } from "@tanstack/react-router";
import { Check, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { useRefresh } from "~/features/groups/components/use-refresh";
import { CURRENCIES } from "~/features/money/amount";
import { useTRPC } from "~/platform/trpc-client";

type Draft = { key: string; name: string; userId: string | null };

const nameOf = (member: { name: string; email: string }) =>
  member.name.trim() || member.email.split("@")[0]!;

export function NewGroupDialog({ onClose }: { onClose: () => void }) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const { session } = useRouteContext({ from: "/_app" });
  const { data: members } = useSuspenseQuery(
    trpc.groups.members.queryOptions(),
  );
  const me = session.user;
  const retry = useRetryId();
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState<(typeof CURRENCIES)[number]>("EUR");
  const [guest, setGuest] = useState("");
  const [people, setPeople] = useState<Draft[]>([
    { key: me.id, name: me.name?.trim() || "Me", userId: me.id },
  ]);

  const create = useMutation(
    trpc.groups.create.mutationOptions({
      onSuccess: async ({ id }) => {
        await refresh();
        onClose();
        void navigate({ to: "/g/$groupId", params: { groupId: id } });
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  function toggleMember(member: (typeof members)[number]) {
    setPeople((list) =>
      list.some((item) => item.userId === member.userId)
        ? list.filter((item) => item.userId !== member.userId)
        : [
            ...list,
            { key: member.userId, name: nameOf(member), userId: member.userId },
          ],
    );
  }

  function addGuest() {
    const value = guest.trim();
    if (!value) return;
    setPeople((list) => [
      ...list,
      { key: `guest-${Date.now()}`, name: value, userId: null },
    ]);
    setGuest("");
  }

  return (
    <Modal title="New group" onClose={onClose}>
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          const input = {
            name: name.trim() || "New group",
            currency,
            people: people.map(({ name: who, userId }) => ({
              name: who,
              userId,
            })),
          };
          create.mutate({ id: retry.idFor(input), ...input });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <TextField
            label="Name"
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Trip to Tartu"
            maxLength={120}
          />
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Currency</span>
            <select
              value={currency}
              onChange={(event) =>
                setCurrency(event.target.value as typeof currency)
              }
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
          <ul className="flex flex-wrap gap-2">
            {people.map((item) => (
              <li
                key={item.key}
                className="border-line-strong bg-raised/60 rounded-chip flex h-8 items-center gap-1 border pr-1 pl-2.5 text-sm"
              >
                {item.userId === me.id ? `${item.name} (you)` : item.name}
                {item.userId ? null : (
                  <span className="text-fg-subtle text-2xs">guest</span>
                )}
                <button
                  type="button"
                  aria-label={`Remove ${item.name}`}
                  onClick={() =>
                    setPeople((list) => list.filter((row) => row !== item))
                  }
                  className="text-fg-subtle hover:text-fg grid size-6 cursor-pointer place-items-center"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <input
              value={guest}
              onChange={(event) => setGuest(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addGuest();
                }
              }}
              placeholder="Add someone by name"
              aria-label="Name of a guest"
              maxLength={80}
              className={cn(inputClasses, "h-9")}
            />
            <Button size="sm" className="h-9" onClick={addGuest}>
              <Plus />
              Add
            </Button>
          </div>
          <p className="text-fg-subtle text-caption">
            Guests need no account. Link them to a member later.
          </p>
        </div>

        {members.some((member) => member.userId !== me.id) ? (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">People you know</span>
            <div className="flex flex-wrap gap-2">
              {members
                .filter((member) => member.userId !== me.id)
                .map((member) => {
                  const picked = people.some(
                    (item) => item.userId === member.userId,
                  );
                  return (
                    <button
                      key={member.userId}
                      type="button"
                      aria-pressed={picked}
                      onClick={() => toggleMember(member)}
                      className={cn(
                        "rounded-chip flex h-8 cursor-pointer items-center gap-1.5 border px-2.5 text-sm transition-colors",
                        picked
                          ? "border-accent/60 bg-accent/12 text-fg"
                          : "border-line-strong text-fg-muted hover:text-fg",
                      )}
                    >
                      {picked ? <Check className="size-3.5" /> : null}
                      {nameOf(member)}
                    </button>
                  );
                })}
            </div>
          </div>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={create.isPending}>
            Make group
          </Button>
        </div>
      </form>
    </Modal>
  );
}
