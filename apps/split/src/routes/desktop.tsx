import { createFileRoute, redirect } from "@tanstack/react-router";
import {
  desktopPort,
  desktopRedirect,
  isChallenge,
} from "~/features/connect/challenge";
import { ConnectPage } from "~/features/connect/components/ConnectPage";
import { getSession } from "~/features/session/functions";
import { accountLoginUrl, accountUrl } from "~/platform/account-links";

type Search = { challenge: string; state: string; port: number };

export const Route = createFileRoute("/desktop")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const challenge =
      typeof search.challenge === "string" ? search.challenge : "";
    const state = typeof search.state === "string" ? search.state : "";
    return {
      challenge: isChallenge(challenge) ? challenge : "",
      state: /^[\w-]{16,64}$/.test(state) ? state : "",
      port: desktopPort(search.port),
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
      { title: "Connect the desktop app · Soroi Split" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: DesktopConnect,
});

function DesktopConnect() {
  const search = Route.useSearch();
  const { challenge, state, port } = search;
  const { session } = Route.useRouteContext();
  return (
    <ConnectPage
      device="desktop"
      challenge={challenge}
      state={state}
      redirect={port ? desktopRedirect(port) : ""}
      workspace={session.workspace!.name}
      email={session.user.email}
      search={search}
    />
  );
}
