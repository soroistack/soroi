import type { PostRequest } from "~/features/posts/post-request";
import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { AGENT_PROMPT } from "~/features/posts/post-request";
import { useTRPC } from "~/platform/trpc-client";
import { CodeBlock } from "~/ui/CodeBlock";

function describe(request: PostRequest, baseName: string | null) {
  const asked = request.instruction ? `: “${request.instruction}”` : "";
  if (request.kind === "designs") return `4 designs and 4 copies${asked}`;
  if (request.kind === "variants")
    return `3 variants of “${baseName ?? "the design"}”${asked}`;
  return `3 more copies${asked}`;
}

// Marketing has no AI of its own. The team's agent picks this up over MCP.
export function RequestNotice({
  postId,
  request,
  baseName,
}: {
  postId: string;
  request: PostRequest;
  baseName: string | null;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const cancel = useMutation(
    trpc.posts.cancelRequest.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: trpc.posts.get.queryKey({ postId }),
        }),
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <div
      role="status"
      className="rounded-panel border-accent/40 bg-accent/5 flex flex-col gap-3 border p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-center gap-2 text-sm">
          <LoaderCircle className="text-accent size-4 shrink-0 animate-spin" />
          <span>
            <span className="font-medium">Waiting for your AI</span>
            <span className="text-fg-muted">
              {" "}
              · {describe(request, baseName)}
            </span>
          </span>
        </p>
        <Button
          size="sm"
          variant="ghost"
          loading={cancel.isPending}
          onClick={() => cancel.mutate({ postId })}
        >
          Cancel
        </Button>
      </div>
      <p className="text-fg-muted text-caption">
        Tell your AI agent this. It needs Marketing connected under{" "}
        <Link to="/connect" className="text-fg underline underline-offset-2">
          Connect AI
        </Link>
        . The new work shows up here.
      </p>
      <CodeBlock code={AGENT_PROMPT} label="Copy prompt" />
    </div>
  );
}
