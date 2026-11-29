import { createFileRoute, redirect } from "@tanstack/react-router";
import { requireViewer } from "~/features/accounts/session";
import { accountHref } from "~/features/accounts/suite-links";
import { NewWorkspacePage } from "~/features/workspaces/components/NewWorkspacePage";

export const Route = createFileRoute("/new_/workspace")({
  // Suite workspaces are made in Soroi Account.
  beforeLoad: ({ context, location }) => {
    if (context.suite)
      throw redirect({ href: accountHref(context.suite, "/welcome") });
    return requireViewer({ data: { next: location.href } });
  },
  head: ({ match }) => ({
    meta: [{ title: `New workspace · ${match.context.instanceName}` }],
  }),
  component: NewWorkspacePage,
});
