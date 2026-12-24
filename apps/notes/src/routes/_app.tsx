import type { SessionData } from "~/features/session/functions";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { Landing } from "~/features/landing/components/Landing";
import { sessionQuery } from "~/features/session/functions";
import { AppShell } from "~/features/shell/components/AppShell";
import { accountLoginUrl, accountUrl } from "~/platform/account-links";

// Signed-out visitors go to the Soroi Account login, except at "/": there they see the landing page.
// "/?about=1" shows it to everyone, so links to the downloads also work when signed in.
// The shell and the pages under it render only with a session. A person with no workspace
// gets in only when a page is shared with them.
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location, context }) => {
    const session = await context.queryClient.ensureQueryData(sessionQuery);
    if (location.pathname === "/" && (!session || "about" in location.search))
      return { session: null as unknown as SessionData, landing: true };
    if (!session) throw redirect({ href: accountLoginUrl(location.href) });
    if (!session.workspace && !session.hasShared)
      throw redirect({ href: accountUrl("/welcome") });
    return { session, landing: false };
  },
  // The sidebar, ⌘K and page links all read the page list, so it loads with the shell.
  // The sidebar splits tasks from the backlog, so it needs the task settings too.
  loader: ({ context }) =>
    context.landing
      ? undefined
      : Promise.all([
          context.queryClient.ensureQueryData(
            context.trpc.pages.list.queryOptions(),
          ),
          context.queryClient.ensureQueryData(
            context.trpc.tasks.settings.queryOptions(),
          ),
          context.queryClient.ensureQueryData(
            context.trpc.access.withMe.queryOptions(),
          ),
        ]),
  component: RouteComponent,
});

function RouteComponent() {
  const { landing } = Route.useRouteContext();
  return landing ? <Landing /> : <AppShell />;
}
