import type { Member } from "~/features/members/server/members";
import { Avatar } from "@soroi/ui";

export function PersonAvatar({ person }: { person: Member }) {
  return (
    <Avatar
      name={person.name}
      email={person.email}
      color={person.color}
      className="size-10 text-sm"
    />
  );
}
