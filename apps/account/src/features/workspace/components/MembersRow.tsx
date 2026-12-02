import type { MemberColorId } from "@soroi/suite";
import { Link } from "@tanstack/react-router";
import { Avatar } from "~/ui/Avatar";
import { buttonVariants } from "~/ui/button-variants";
import { SettingRow } from "~/ui/SettingRow";

const STACK = 5;

function countText(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function MembersRow({
  members,
}: {
  members: {
    id: string;
    name: string | null;
    email: string;
    role: string;
    color: MemberColorId | null;
  }[];
}) {
  const count = (role: string) =>
    members.filter((member) => member.role === role).length;
  return (
    <SettingRow
      label={
        <span className="flex items-center gap-3">
          <span className="flex -space-x-1.5">
            {members.slice(0, STACK).map((member) => (
              <Avatar
                key={member.id}
                name={member.name}
                email={member.email}
                color={member.color}
                className="ring-surface size-8 ring-2"
              />
            ))}
          </span>
          {members.length} {members.length === 1 ? "person" : "people"}
        </span>
      }
      value={`${countText(count("owner"), "owner")}, ${countText(count("admin"), "admin")} and ${countText(count("member"), "member")}. Every Soroi app sees the same people.`}
      action={
        <Link to="/people" className={buttonVariants({ size: "sm" })}>
          Manage people
        </Link>
      }
    />
  );
}
