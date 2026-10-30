import { createFileRoute, Outlet } from "@tanstack/react-router";
import { getViewer, requireUser } from "~/features/accounts/session-guards";

// Every signed-in app page sits under this pathless layout. Signed-out visitors go to /sign-in.
// The exception is "/": there they get `user: null` and see the public landing page.
export const Route = createFileRoute("/_app")({
  beforeLoad: ({ location }) =>
    location.pathname === "/"
      ? getViewer()
      : requireUser({ data: { redirect: location.href } }),
  loader: async ({ context }) => {
    // "2 min ago" labels render from this time on the server and in hydration (useNow).
    const renderedAt = Date.now();
    if (!context.user) return { renderedAt };
    const { queryClient, trpc } = context;
    await Promise.all([
      queryClient.ensureQueryData(trpc.workspaces.me.queryOptions()),
      // The approvals count in the sidebar. It refetches on an interval after load.
      queryClient.ensureQueryData(trpc.operations.listPending.queryOptions()),
    ]);
    return { renderedAt };
  },
  component: Outlet,
});
