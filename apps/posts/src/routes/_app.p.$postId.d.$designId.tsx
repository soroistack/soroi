import { createFileRoute } from "@tanstack/react-router";
import { DesignEditor } from "~/features/designs/components/DesignEditor";

export const Route = createFileRoute("/_app/p/$postId/d/$designId")({
  // A new design id starts the editor's drafts over.
  remountDeps: ({ params }) => params.designId,
  component: DesignEditor,
});
