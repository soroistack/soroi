import { createFileRoute, Outlet } from "@tanstack/react-router";
import { getViewer, requireUser } from "~/features/accounts/session-guards";

// The superadmin console. Signed-out visitors get its 404, not a sign-in redirect that would reveal it.
function isAdminPath(pathname: string) {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

// Every signed-in app page sits under this pathless layout. Signed-out visitors go to /sign-in.
// The exceptions get `user: null`: "/" shows the public landing page, and /admin* shows a 404.
export const Route = createFileRoute("/_app")({
  beforeLoad: ({ location }) =>
    location.pathname === "/" || isAdminPath(location.pathname)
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
