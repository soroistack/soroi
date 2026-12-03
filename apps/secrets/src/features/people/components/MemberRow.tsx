import type { MemberColorId } from "@soroi/suite";
import { Avatar } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { Badge } from "~/ui/Badge";
import { personName } from "~/ui/person-name";

export function MemberRow({
  member,
  isMe,
  canManage,
}: {
  member: {
    user: { id: string; name: string | null; email: string };
    role: "owner" | "admin" | "member";
    projects: number;
    color: MemberColorId | null;
  };
  isMe: boolean;
  canManage: boolean;
}) {
  const name = (
    <span className="truncate text-sm font-medium">
      {personName(member.user)}
      {isMe ? <span className="text-fg-subtle font-normal"> (you)</span> : null}
    </span>
  );
  return (
    <li className="border-line flex flex-wrap items-center gap-3 border-b px-4 py-2.5 last:border-b-0">
      <Avatar
        name={member.user.name}
        email={member.user.email}
        color={member.color}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        {canManage ? (
          <Link
            to="/people/$userId"
            params={{ userId: member.user.id }}
            className="hover:underline"
          >
            {name}
          </Link>
        ) : (
          name
        )}
        {member.user.name ? (
          <span className="text-fg-subtle text-caption truncate">
            {member.user.email}
          </span>
        ) : null}
      </div>
      <span className="text-fg-subtle text-caption">
        {member.projects} {member.projects === 1 ? "project" : "projects"}
      </span>
      <Badge tone={member.role === "owner" ? "accent" : "neutral"}>
        {member.role}
      </Badge>
    </li>
  );
}
