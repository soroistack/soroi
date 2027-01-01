import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useRefresh } from "~/features/groups/components/use-refresh";
import { useTRPC } from "~/platform/trpc-client";

export function JoinGroupPanel({ groupId }: { groupId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const refresh = useRefresh(groupId);
  const join = useMutation(
    trpc.groups.join.mutationOptions({
      onSuccess: () =>
        Promise.all([
          refresh(),
          queryClient.invalidateQueries({
            queryKey: trpc.groups.members.queryKey(),
          }),
        ]),
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <div className="bg-raised/60 rounded-panel flex flex-wrap items-center justify-between gap-3 p-4">
      <p className="text-fg-muted text-sm">
        You were added to this group by e-mail. The others see your account and
        payment details after you join or change something here.
      </p>
      <Button
        variant="primary"
        size="sm"
        loading={join.isPending}
        onClick={() => join.mutate({ groupId })}
      >
        Join group
      </Button>
    </div>
  );
}
