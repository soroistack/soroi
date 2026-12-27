import { createFileRoute, redirect, useLocation } from "@tanstack/react-router";
import { Landing } from "~/features/landing/components/Landing";
import { viewerQuery } from "~/features/session/get-viewer";
import { AppShell } from "~/features/shell/components/AppShell";
import { accountLoginUrl, accountUrl } from "~/platform/account-links";

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location, context }) => {
    const viewer = await context.queryClient.ensureQueryData(viewerQuery);
    // The setup guides are public, so people can read them before they sign up.
    if (location.pathname.startsWith("/docs")) return { viewer };
    // Signed-out visitors see the landing page at "/".
    if (!viewer && location.pathname === "/") return { viewer };
    if (!viewer) throw redirect({ href: accountLoginUrl(location.href) });
    if (!viewer.workspaceId) throw redirect({ href: accountUrl("/welcome") });
    return { viewer };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { viewer } = Route.useRouteContext();
  const isHome = useLocation({ select: ({ pathname }) => pathname === "/" });
  return !viewer && isHome ? <Landing /> : <AppShell />;
}
