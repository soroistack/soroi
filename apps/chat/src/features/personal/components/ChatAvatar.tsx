import { Avatar, cn } from "@soroi/ui";
import { Users } from "lucide-react";
import { useMembers } from "~/features/members/components/use-members";

export function ChatAvatar({
  chat,
  className,
}: {
  chat: { kind: string; people: string[] };
  className: string;
}) {
  const { memberOf } = useMembers();
  if (chat.kind === "group")
    return (
      <span
        className={cn(
          "bg-accent/15 text-accent grid shrink-0 place-items-center rounded-full",
          className,
        )}
      >
        <Users className="size-1/2" />
      </span>
    );
  const person = memberOf(chat.people[0] ?? "");
  return (
    <Avatar
      name={person?.name ?? null}
      email={null}
      color={person?.color}
      className={className}
    />
  );
}
