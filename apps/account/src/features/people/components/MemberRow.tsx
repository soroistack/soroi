import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Avatar } from "~/ui/Avatar";
import { Badge } from "~/ui/Badge";
import { cn } from "~/ui/class-names";
import { ConfirmButton } from "~/ui/ConfirmButton";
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
  const remove = useMutation(
    trpc.people.remove.mutationOptions({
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
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
      <Avatar
        name={member.user.name}
        email={member.user.email}
        className="size-8"
      />
      <div className="flex min-w-0 flex-1 basis-40 flex-col">
        {name}
        {member.user.name ? (
          <span className="text-fg-subtle text-caption truncate">
            {member.user.email}
          </span>
        ) : null}
      </div>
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
        <Badge
          tone={member.role === "owner" ? "accent" : "neutral"}
          className="capitalize"
        >
          {member.role}
        </Badge>
      )}
      {canManage && member.role !== "owner" && !isMe ? (
        <ConfirmButton
          size="sm"
          variant="ghost"
          disabled={remove.isPending}
          confirmLabel="Remove from all apps"
          onConfirm={() => remove.mutate({ userId: member.user.id })}
        >
          Remove
        </ConfirmButton>
      ) : null}
    </li>
  );
}
