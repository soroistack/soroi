import { createFileRoute, Outlet } from "@tanstack/react-router";
import { cachedUser } from "~/features/accounts/session-guards";

// Every signed-in app page sits under this pathless layout. Signed-out visitors go to the
// Soroi Account login, except at "/": they get `user: null` there and see the landing page.
export const Route = createFileRoute("/_app")({
  beforeLoad: ({ location, context }) =>
    cachedUser(context.queryClient, {
      redirect: location.href,
      allowSignedOut: location.pathname === "/",
      allowNotEnabled: location.pathname === "/sdk-keys",
    }),
  loader: async ({ context }) => {
    // "2 min ago" labels render from this time on the server and in hydration (useNow).
    const renderedAt = Date.now();
    // SDK keys open in workspaces without Deploy too. They get the page without the Deploy shell.
    if (!context.user || !context.deployEnabled) return { renderedAt };
    const { queryClient, trpc } = context;
    await Promise.all([
      queryClient.ensureQueryData(trpc.workspaces.me.queryOptions()),
      queryClient.ensureQueryData(trpc.buckets.access.queryOptions()),
    ]);
    return { renderedAt };
  },
  component: Outlet,
});
