import type { RemoteCursor } from "~/features/live/use-live-board";

// The other people who have the board open, one dot per name.
export function PresenceAvatars({ cursors }: { cursors: RemoteCursor[] }) {
  const people = [
    ...new Map(cursors.map((cursor) => [cursor.name, cursor])).values(),
  ];
  if (people.length === 0) return null;
  return (
    <ul className="flex items-center -space-x-1.5" aria-label="Also here">
      {people.slice(0, 6).map((person) => (
        <li
          key={person.session}
          title={person.name}
          className="ring-surface text-2xs grid size-7 place-items-center rounded-full font-semibold text-white ring-2"
          style={{ backgroundColor: `oklch(0.62 0.17 ${person.hue})` }}
        >
          {person.name.slice(0, 1).toUpperCase()}
        </li>
      ))}
      {people.length > 6 ? (
        <li className="text-fg-muted text-2xs pl-3">+{people.length - 6}</li>
      ) : null}
    </ul>
  );
}
