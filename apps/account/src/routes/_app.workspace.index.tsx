import { createFileRoute } from "@tanstack/react-router";
import { WorkspacePage } from "~/features/workspace/components/WorkspacePage";
import { getWorkspace } from "~/features/workspace/functions";

export const Route = createFileRoute("/_app/workspace/")({
  loader: () => getWorkspace(),
  head: () => ({ meta: [{ title: "Workspace · Soroi Account" }] }),
  component: WorkspacePage,
});
