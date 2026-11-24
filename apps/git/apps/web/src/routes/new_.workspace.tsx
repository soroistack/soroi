import { createFileRoute } from "@tanstack/react-router";
import { requireViewer } from "~/features/accounts/session";
import { NewWorkspacePage } from "~/features/workspaces/components/NewWorkspacePage";

export const Route = createFileRoute("/new_/workspace")({
  beforeLoad: ({ location }) =>
    requireViewer({ data: { next: location.href } }),
  head: ({ match }) => ({
    meta: [{ title: `New workspace · ${match.context.instanceName}` }],
  }),
  component: NewWorkspacePage,
});
