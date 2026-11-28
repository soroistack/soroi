import { createFileRoute, Outlet } from "@tanstack/react-router";
import { requireViewer } from "~/features/accounts/session";

// Every settings page needs a login. Visitors go to /login and come back here after it.
export const Route = createFileRoute("/settings")({
  beforeLoad: ({ location }) =>
    requireViewer({ data: { next: location.href } }),
  head: ({ match }) => ({
    meta: [{ title: `Settings · ${match.context.instanceName}` }],
  }),
  component: Outlet,
});
