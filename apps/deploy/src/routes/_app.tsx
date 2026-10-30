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
    if (!context.user) return;
    await context.queryClient.ensureQueryData(
      context.trpc.workspaces.me.queryOptions(),
    );
  },
  component: Outlet,
});
