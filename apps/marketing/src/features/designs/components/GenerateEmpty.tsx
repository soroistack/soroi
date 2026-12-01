import { Button } from "@soroi/ui";
import { Sparkles } from "lucide-react";
import { useRequest } from "~/features/posts/use-request";

// Shown when a post has no designs and nothing is asked of the AI.
export function GenerateEmpty({ postId }: { postId: string }) {
  const request = useRequest(postId);
  return (
    <div className="rounded-panel border-line-strong flex flex-col items-start gap-3 border border-dashed p-6">
      <p className="font-medium">No designs yet</p>
      <p className="text-fg-muted text-sm">
        Save a request, then ask your AI agent to do it. It makes 4 designs and
        4 copies from the brief.
      </p>
      <Button
        variant="primary"
        loading={request.isPending}
        onClick={() =>
          request.mutate({ postId, kind: "designs", instruction: "" })
        }
      >
        <Sparkles />
        Ask for designs
      </Button>
    </div>
  );
}
