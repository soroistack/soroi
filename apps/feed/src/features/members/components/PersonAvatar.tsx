import { Avatar, cn } from "@soroi/ui";
import { colorOf } from "~/features/members/colors";

export function PersonAvatar({
  person,
  className,
}: {
  person: { id: string; name: string };
  className?: string;
}) {
  return (
    <Avatar
      name={person.name}
      email={null}
      color={colorOf(person.id)}
      className={cn("border-0", className)}
    />
  );
}
