import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

// Shown when the first AI round failed or the post came from MCP without designs.
export function GenerateEmpty({ postId }: { postId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const generate = useMutation(
    trpc.posts.generate.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: trpc.posts.get.queryKey({ postId }),
        }),
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <div className="rounded-panel border-line-strong flex flex-col items-start gap-3 border border-dashed p-6">
      <p className="font-medium">No designs yet</p>
      <p className="text-fg-muted text-sm">
        The AI makes 4 designs and 4 copies from the brief.
      </p>
      <Button
        variant="primary"
        loading={generate.isPending}
        onClick={() => generate.mutate({ postId })}
      >
        <Sparkles />
        Make designs
      </Button>
    </div>
  );
}
