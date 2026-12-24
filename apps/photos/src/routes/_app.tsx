import type { SessionData } from "~/features/session/functions";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { Landing } from "~/features/landing/components/Landing";
import { todayIn } from "~/features/media/dates";
import { sessionQuery } from "~/features/session/functions";
import { AppShell } from "~/features/shell/components/AppShell";
import { accountLoginUrl, accountUrl } from "~/platform/account-links";

// Signed-out visitors go to the Soroi Account login, except at "/": there they see the landing page.
// "/?about=1" shows it to everyone, so links to the downloads also work when signed in.
// The shell and the pages under it render only with a session.
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location, context }) => {
    const session = await context.queryClient.ensureQueryData(sessionQuery);
    if (location.pathname === "/" && (!session || "about" in location.search))
      return {
        session: null as unknown as SessionData,
        landing: true,
        today: "",
      };
    if (!session) throw redirect({ href: accountLoginUrl(location.href) });
    if (!session.workspace) throw redirect({ href: accountUrl("/welcome") });
    return { session, landing: false, today: todayIn(session.timeZone) };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { landing } = Route.useRouteContext();
  return landing ? <Landing /> : <AppShell />;
}
