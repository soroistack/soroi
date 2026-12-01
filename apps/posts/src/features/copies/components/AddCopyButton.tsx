import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

export function AddCopyButton({ postId }: { postId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const add = useMutation(
    trpc.posts.addCopy.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: trpc.posts.get.queryKey({ postId }),
        }),
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <Button
      variant="secondary"
      loading={add.isPending}
      onClick={() => add.mutate({ postId })}
    >
      <Plus />
      Write a copy by hand
    </Button>
  );
}
