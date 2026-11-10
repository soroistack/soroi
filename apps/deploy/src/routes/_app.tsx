import { createFileRoute, Outlet } from "@tanstack/react-router";
import { requireUser } from "~/features/accounts/session-guards";

// Every signed-in app page sits under this pathless layout. Signed-out visitors go to /sign-in.
export const Route = createFileRoute("/_app")({
  beforeLoad: ({ location }) =>
    requireUser({ data: { redirect: location.href } }),
  loader: async ({ context }) => {
    // "2 min ago" labels render from this time on the server and in hydration (useNow).
    const renderedAt = Date.now();
    const { queryClient, trpc } = context;
    await Promise.all([
      queryClient.ensureQueryData(trpc.workspaces.me.queryOptions()),
    ]);
    return { renderedAt };
  },
  component: Outlet,
});
