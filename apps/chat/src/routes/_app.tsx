import { createFileRoute, redirect } from "@tanstack/react-router";
import { Landing } from "~/features/landing/components/Landing";
import { demoSession } from "~/features/landing/demo-messages";
import { getSession } from "~/features/session/functions";
import { AppShell } from "~/features/shell/components/AppShell";
import { accountLoginUrl, accountUrl } from "~/platform/account-links";

// Signed-out visitors go to the Soroi Account login, except at "/": there they see the landing page,
// whose demos run the app's own parts with a demo session.
// The shell and the pages under it render only with a session.
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    const session = await getSession();
    if (!session && location.pathname === "/")
      return { session: demoSession, landing: true };
    if (!session) throw redirect({ href: accountLoginUrl(location.href) });
    if (!session.workspace) throw redirect({ href: accountUrl("/welcome") });
    return { session, landing: false };
  },
  loader: async ({ context }) => {
    if (context.landing) return;
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.channels.sidebar.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.members.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.channels.unreadByWorkspace.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.emojis.list.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { landing } = Route.useRouteContext();
  return landing ? <Landing /> : <AppShell />;
}
