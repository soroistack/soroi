import { createFileRoute } from "@tanstack/react-router";
import { DesignEditor } from "~/features/designs/components/DesignEditor";

export const Route = createFileRoute("/_app/p/$postId/d/$designId")({
  // A new design id starts the editor's drafts over.
  remountDeps: ({ params }) => params.designId,
  // Always fresh: an agent may have changed the design, which adds an undo step.
  loader: ({ context, params }) =>
    context.queryClient.fetchQuery({
      ...context.trpc.posts.designHistory.queryOptions(params),
      staleTime: 0,
    }),
  component: DesignEditor,
});
