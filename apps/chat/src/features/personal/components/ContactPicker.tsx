import { Avatar } from "@soroi/ui";
import { useQuery } from "@tanstack/react-query";
import { useMembers } from "~/features/members/components/use-members";
import { useTRPC } from "~/platform/trpc-client";

// People to invite to a group: the ones the person has a chat with, without `except`.
export function ContactPicker({
  picked,
  onChange,
  except = [],
}: {
  picked: string[];
  onChange: (userIds: string[]) => void;
  except?: string[];
}) {
  const trpc = useTRPC();
  const { data } = useQuery(trpc.personal.groups.contacts.queryOptions());
  const { members } = useMembers();
  if (!data) return null;
  const people = members.filter(
    (person) => data.includes(person.userId) && !except.includes(person.userId),
  );
  if (!people.length)
    return (
      <p className="text-fg-subtle text-sm">
        {data.length
          ? "Everyone you chat with is here or invited."
          : "Start a chat with someone first. Then you can invite them to a group."}
      </p>
    );
  return (
    <ul className="-mx-2 flex max-h-60 flex-col overflow-y-auto">
      {people.map((person) => (
        <li key={person.userId}>
          <label className="rounded-control hover:bg-raised flex cursor-pointer items-center gap-3 px-2 py-1.5 text-sm transition-colors">
            <input
              type="checkbox"
              checked={picked.includes(person.userId)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...picked, person.userId]
                    : picked.filter((id) => id !== person.userId),
                )
              }
              className="accent-accent size-4"
            />
            <Avatar
              name={person.name}
              email={null}
              color={person.color}
              className="size-6"
            />
            <span className="truncate font-medium">{person.name}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}
