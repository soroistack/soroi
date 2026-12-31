import type { SessionData } from "~/features/session/functions";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { Landing } from "~/features/landing/components/Landing";
import { getSession } from "~/features/session/functions";
import { AppShell } from "~/features/shell/components/AppShell";
import { accountLoginUrl } from "~/platform/account-links";

// Signed-out visitors go to the Soroi Account login, except at "/": there they see the landing page.
// The shell and the pages under it render only with a session.
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    const session = await getSession();
    if (location.pathname === "/" && (!session || "about" in location.search))
      return { session: null as unknown as SessionData, landing: true };
    if (!session) throw redirect({ href: accountLoginUrl(location.href) });
    if (
      !session.workspace ||
      (location.pathname === "/" && session.lastSpace === "personal")
    )
      throw redirect({ to: "/personal" });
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
      context.queryClient.ensureQueryData(
        context.trpc.calls.open.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.personal.waiting.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { landing } = Route.useRouteContext();
  return landing ? <Landing /> : <AppShell />;
}
