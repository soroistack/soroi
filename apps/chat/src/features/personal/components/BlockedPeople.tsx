import { Avatar, Button } from "@soroi/ui";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { usePersonalChange } from "~/features/personal/components/use-personal-change";
import { useTRPC } from "~/platform/trpc-client";

export function BlockedPeople() {
  const trpc = useTRPC();
  const { refresh, onError } = usePersonalChange();
  const { data } = useSuspenseQuery(trpc.personal.blocks.list.queryOptions());
  const unblock = useMutation(
    trpc.personal.blocks.remove.mutationOptions({
      onSuccess: refresh,
      onError,
    }),
  );
  if (!data.length) return null;
  return (
    <section className="flex flex-col gap-1">
      <h2 className="font-display text-base font-medium tracking-tight">
        Blocked people
      </h2>
      <ul className="flex flex-col">
        {data.map((person) => (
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
            <span className="min-w-0 flex-1 truncate">{person.name}</span>
            <Button
              size="sm"
              variant="ghost"
              disabled={unblock.isPending}
              onClick={() => unblock.mutate({ userId: person.userId })}
            >
              Unblock
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
