import { createFileRoute } from "@tanstack/react-router";
import { getNotEnabledWorkspace } from "~/features/accounts/session-guards";
import { NotEnabledPage } from "~/features/workspaces/components/NotEnabledPage";

// The active Soroi workspace has no Deploy settings row (`pnpm workspace:enable` turns it on).
export const Route = createFileRoute("/not-enabled")({
  staticData: { shell: false },
  head: () => ({ meta: [{ title: "Deploy is not enabled · Soroi Deploy" }] }),
  loader: () => getNotEnabledWorkspace(),
  component: RouteComponent,
});

function RouteComponent() {
  const { workspaceName, email } = Route.useLoaderData();
  return <NotEnabledPage workspaceName={workspaceName} email={email} />;
}
