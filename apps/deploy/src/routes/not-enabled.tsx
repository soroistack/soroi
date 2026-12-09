import { createFileRoute } from "@tanstack/react-router";
import { getNotEnabledWorkspace } from "~/features/accounts/session-guards";
import { pageTitle } from "~/features/i18n/page-title";
import { NotEnabledPage } from "~/features/workspaces/components/NotEnabledPage";

// The active Soroi workspace has no Deploy settings row (`pnpm workspace:enable` turns it on).
export const Route = createFileRoute("/not-enabled")({
  staticData: { shell: false },
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.notEnabled") }],
  }),
  loader: () => getNotEnabledWorkspace(),
  component: RouteComponent,
});

function RouteComponent() {
  const data = Route.useLoaderData();
  return <NotEnabledPage {...data} />;
}
