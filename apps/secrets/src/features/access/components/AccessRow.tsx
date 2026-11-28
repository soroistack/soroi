import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Avatar } from "~/ui/Avatar";
import { cn } from "~/ui/class-names";
import { ConfirmButton } from "~/ui/ConfirmButton";
import { inputClasses } from "~/ui/input-classes";
import { personName } from "~/ui/person-name";

export function AccessRow({
  projectId,
  row,
  canManage,
  isMe,
}: {
  projectId: string;
  row: {
    userId: string;
    name: string | null;
    email: string | null;
    canEdit: boolean;
  };
  canManage: boolean;
  isMe: boolean;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const onError = (error: { message: string }) => toast.error(error.message);
  const change = useMutation(
    trpc.access.grant.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(),
      onError,
    }),
  );
  const revoke = useMutation(
    trpc.access.revoke.mutationOptions({
      onSuccess: async ({ toRotate }) => {
        toast.success(`Access ended for ${personName(row)}`, {
          description:
            toRotate > 0
              ? `${toRotate} secrets to rotate.`
              : "Nothing to rotate.",
        });
        await queryClient.invalidateQueries();
      },
      onError,
    }),
  );

  return (
    <li className="border-line flex flex-wrap items-center gap-3 border-b px-4 py-2.5 last:border-b-0">
      <Avatar name={row.name} email={row.email} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">
          {personName(row)}
          {isMe ? (
            <span className="text-fg-subtle font-normal"> (you)</span>
          ) : null}
        </span>
        {row.name ? (
          <span className="text-fg-subtle text-caption truncate">
            {row.email}
          </span>
        ) : null}
      </div>
      {canManage ? (
        <>
          <select
            aria-label="Access"
            value={row.canEdit ? "edit" : "read"}
            disabled={change.isPending}
            onChange={(event) =>
              change.mutate({
                projectId,
                userId: row.userId,
                canEdit: event.target.value === "edit",
              })
            }
            className={cn(inputClasses, "h-8 w-28")}
          >
            <option value="read">Can read</option>
            <option value="edit">Can edit</option>
          </select>
          <ConfirmButton
            size="sm"
            variant="ghost"
            loading={revoke.isPending}
            confirmLabel="Click again to revoke"
            onConfirm={() => revoke.mutate({ projectId, userId: row.userId })}
          >
            Revoke
          </ConfirmButton>
        </>
      ) : (
        <span className="text-fg-subtle text-caption">
          {row.canEdit ? "Can edit" : "Can read"}
        </span>
      )}
    </li>
  );
}
