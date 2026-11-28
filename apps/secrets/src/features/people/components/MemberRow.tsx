import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Avatar } from "~/ui/Avatar";
import { Badge } from "~/ui/Badge";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";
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
  };
  isMe: boolean;
  canManage: boolean;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const setRole = useMutation(
    trpc.people.setRole.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(),
      onError: (error) => toast.error(error.message),
    }),
  );
  const name = (
    <span className="truncate text-sm font-medium">
      {personName(member.user)}
      {isMe ? <span className="text-fg-subtle font-normal"> (you)</span> : null}
    </span>
  );
  return (
    <li className="border-line flex flex-wrap items-center gap-3 border-b px-4 py-2.5 last:border-b-0">
      <Avatar name={member.user.name} email={member.user.email} />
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
      {canManage && member.role !== "owner" && !isMe ? (
        <select
          aria-label="Role"
          value={member.role}
          disabled={setRole.isPending}
          onChange={(event) =>
            setRole.mutate({
              userId: member.user.id,
              role: event.target.value === "admin" ? "admin" : "member",
            })
          }
          className={cn(inputClasses, "h-8 w-28")}
        >
          <option value="member">Member</option>
          <option value="admin">Admin</option>
        </select>
      ) : (
        <Badge tone={member.role === "owner" ? "accent" : "neutral"}>
          {member.role}
        </Badge>
      )}
    </li>
  );
}
