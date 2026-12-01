import { ConfirmButton } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

export function DeletePostButton({ postId }: { postId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const remove = useMutation(
    trpc.posts.delete.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: trpc.posts.list.queryKey(),
        });
        void navigate({ to: "/" });
        toast.success("Post deleted.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <ConfirmButton
      size="sm"
      confirmLabel="Delete for good"
      onConfirm={() => remove.mutate({ postId })}
    >
      Delete
    </ConfirmButton>
  );
}
