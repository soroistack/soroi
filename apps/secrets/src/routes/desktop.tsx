import { createFileRoute, redirect } from "@tanstack/react-router";
import { isChallenge } from "~/features/connect/challenge";
import { ConnectPage } from "~/features/connect/components/ConnectPage";
import { getSession } from "~/features/session/functions";
import { accountLoginUrl, accountUrl } from "~/platform/account-links";

type Search = { port: number; state: string; challenge?: string };

export const Route = createFileRoute("/desktop")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const { challenge } = search;
    const port = Number(search.port);
    const state = typeof search.state === "string" ? search.state : "";
    return {
      port: Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : 0,
      state: /^[\w-]{16,64}$/.test(state) ? state : "",
      // Only an old version of the app sends no challenge. A broken one stays broken.
      challenge:
        challenge === undefined ||
        (typeof challenge === "string" && isChallenge(challenge))
          ? challenge
          : "",
    };
  },
  beforeLoad: async ({ location }) => {
    const session = await getSession();
    if (!session) throw redirect({ href: accountLoginUrl(location.href) });
    if (!session.workspace) throw redirect({ href: accountUrl("/welcome") });
    return { session };
  },
  head: () => ({
    meta: [
      { title: "Connect the desktop app · Soroi Secrets" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { port, state, challenge } = Route.useSearch();
  const { session } = Route.useRouteContext();
  return (
    <ConnectPage
      target={
        port && state && challenge !== ""
          ? { kind: "desktop", port, state, challenge }
          : null
      }
      workspace={session.workspace!.name}
      email={session.user.email}
    />
  );
}
