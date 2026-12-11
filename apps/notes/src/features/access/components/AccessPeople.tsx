import { Avatar, cn } from "@soroi/ui";

export type AccessPerson = {
  id: string;
  userId: string | null;
  name: string;
  email: string;
  pending: boolean;
};

const SHOWN = 3;

function personName(person: AccessPerson) {
  return person.name.trim() || person.email;
}

// "Toomas Tamm" gives "Toomas", an invite to "kati@example.com" gives "kati".
function shortName(person: AccessPerson) {
  return person.name.trim().split(/\s+/)[0] || person.email.split("@")[0]!;
}

// The people a page is shared with, next to the page title. A click opens the share dialog.
export function AccessPeople({
  people,
  sharedBy,
  onOpen,
}: {
  people: AccessPerson[];
  sharedBy: string | null;
  onOpen: () => void;
}) {
  if (people.length === 0 && !sharedBy) return null;
  const names = people.map(personName);
  const first = people[0] ? shortName(people[0]) : "";
  const label = sharedBy
    ? `Shared by ${sharedBy}`
    : people.length === 1
      ? first
      : `${first} +${people.length - 1}`;
  return (
    <button
      type="button"
      onClick={onOpen}
      title={`People with access: ${names.join(", ") || "only you"}`}
      className="rounded-control text-fg-muted hover:bg-raised hover:text-fg flex h-8 max-w-64 cursor-pointer items-center gap-2 px-2 text-sm"
    >
      <span className="flex shrink-0 -space-x-1">
        {people.slice(0, SHOWN).map((person) => (
          <Avatar
            key={person.id}
            name={person.name || null}
            email={person.email}
            className={cn(
              "ring-canvas size-6 ring-2",
              person.pending && "opacity-60",
            )}
          />
        ))}
      </span>
      <span className="truncate">{label}</span>
    </button>
  );
}
