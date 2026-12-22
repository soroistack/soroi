import type { AccessPerson } from "~/features/access/components/AccessPeople";
import { Avatar, Button } from "@soroi/ui";

export function PersonRow({
  person,
  removeLabel,
  removing,
  onRemove,
}: {
  person: AccessPerson;
  removeLabel: string | null;
  removing: boolean;
  onRemove: () => void;
}) {
  const name = person.name.trim();
  return (
    <li className="flex items-center gap-3 py-2">
      <Avatar name={name || null} email={person.email} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">
          {name || person.email}
        </span>
        <span className="text-fg-subtle text-caption truncate">
          {person.pending
            ? "Invited, not signed up yet"
            : name
              ? person.email
              : "Can read and edit"}
        </span>
      </span>
      {removeLabel ? (
        <Button variant="ghost" size="sm" loading={removing} onClick={onRemove}>
          {removeLabel}
        </Button>
      ) : null}
    </li>
  );
}
