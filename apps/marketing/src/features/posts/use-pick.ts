import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

// Picks show at once. The server confirms in the background.
export function usePick(postId: string) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const queryKey = trpc.posts.get.queryKey({ postId });
  const mutation = useMutation(
    trpc.posts.pick.mutationOptions({
      onMutate: ({ designId, copyId }) => {
        const before = queryClient.getQueryData(queryKey);
        if (before) {
          queryClient.setQueryData(queryKey, {
            ...before,
            post: {
              ...before.post,
              pickedDesignId: designId ?? before.post.pickedDesignId,
              pickedCopyId: copyId ?? before.post.pickedCopyId,
            },
          });
        }
        return { before };
      },
      onError: (error, _input, context) => {
        if (context?.before) queryClient.setQueryData(queryKey, context.before);
        toast.error(error.message);
      },
      onSettled: () =>
        queryClient.invalidateQueries({ queryKey: trpc.posts.list.queryKey() }),
    }),
  );
  return (choice: { designId?: string; copyId?: string }) =>
    mutation.mutate({ postId, ...choice });
}
