import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { LAYOUTS } from "~/features/designs/spec";
import { LAYOUT_LABELS } from "~/features/designs/templates";
import { useTRPC } from "~/platform/trpc-client";

// Starts a design from a layout and opens it in the editor. No AI involved.
export function StartByHand({ postId }: { postId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const start = useMutation(
    trpc.posts.startDesign.mutationOptions({
      onSuccess: async ({ id }) => {
        await queryClient.invalidateQueries({
          queryKey: trpc.posts.get.queryKey({ postId }),
        });
        void navigate({
          to: "/p/$postId/d/$designId",
          params: { postId, designId: id },
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <section className="rounded-panel border-line-strong flex flex-col items-start gap-3 border border-dashed p-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-semibold">Or start by hand</h2>
        <p className="text-fg-muted text-caption">
          Pick a layout. It opens in the editor with the post title as the
          headline.
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {LAYOUTS.map((layout) => (
          <Button
            key={layout}
            size="sm"
            variant="secondary"
            disabled={start.isPending}
            onClick={() => start.mutate({ postId, layout })}
          >
            {LAYOUT_LABELS[layout]}
          </Button>
        ))}
      </div>
    </section>
  );
}
