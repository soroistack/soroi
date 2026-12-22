import type { useMembers } from "~/features/members/components/use-members";
import { Avatar, cn } from "@soroi/ui";

type Member = ReturnType<typeof useMembers>["members"][number];

// The list above the text field while someone types @name.
export function MentionSuggestions({
  members,
  picked,
  onChoose,
  onHover,
}: {
  members: Member[];
  picked: number;
  onChoose: (member: Member) => void;
  onHover: (index: number) => void;
}) {
  return (
    <ul
      role="listbox"
      aria-label="People"
      className="rounded-panel bg-surface shadow-menu absolute inset-x-0 bottom-full z-20 mb-2 flex flex-col p-1.5"
    >
      {members.map((member, i) => (
        <li key={member.userId} role="option" aria-selected={i === picked}>
          <button
            type="button"
            onMouseDown={(event) => {
              event.preventDefault();
              onChoose(member);
            }}
            onMouseEnter={() => onHover(i)}
            className={cn(
              "rounded-control flex w-full cursor-pointer items-center gap-2.5 px-2.5 py-1.5 text-left text-sm",
              i === picked && "bg-raised",
            )}
          >
            <Avatar
              name={member.name}
              email={member.email}
              color={member.color}
              className="size-6"
            />
            <span className="font-medium">
              {member.name.trim() || member.email}
            </span>
            <span className="text-fg-subtle truncate">{member.email}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
