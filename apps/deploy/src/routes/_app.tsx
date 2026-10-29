import { createFileRoute, Outlet } from "@tanstack/react-router";
import { requireUser } from "~/features/accounts/session-guards";

// Every signed-in app page sits under this pathless layout. Signed-out visitors go to /sign-in.
export const Route = createFileRoute("/_app")({
  beforeLoad: ({ location }) =>
    requireUser({ data: { redirect: location.href } }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.workspaces.me.queryOptions(),
    );
  },
  component: Outlet,
});
