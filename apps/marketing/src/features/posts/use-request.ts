import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

// Asks the team's AI agent for work. The page then polls until the agent answers over MCP.
export function useRequest(postId: string, onSent?: () => void) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useMutation(
    trpc.posts.request.mutationOptions({
      onSuccess: async () => {
        onSent?.();
        await queryClient.invalidateQueries({
          queryKey: trpc.posts.get.queryKey({ postId }),
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
}
