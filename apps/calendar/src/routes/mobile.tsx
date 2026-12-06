import { createFileRoute, redirect } from "@tanstack/react-router";
import { appRedirect, isChallenge } from "~/features/connect/challenge";
import { ConnectPage } from "~/features/connect/components/ConnectPage";
import { signedInRecently } from "~/features/desktop/functions";
import { getSession } from "~/features/session/functions";
import {
  accountLoginUrl,
  accountReauthUrl,
  accountUrl,
} from "~/platform/account-links";

type Search = { challenge: string; state: string; redirect: string };

export const Route = createFileRoute("/mobile")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const challenge =
      typeof search.challenge === "string" ? search.challenge : "";
    const state = typeof search.state === "string" ? search.state : "";
    const redirect = typeof search.redirect === "string" ? search.redirect : "";
    return {
      challenge: isChallenge(challenge) ? challenge : "",
      state: /^[\w-]{16,64}$/.test(state) ? state : "",
      redirect: appRedirect(redirect),
    };
  },
  beforeLoad: async ({ location }) => {
    const session = await getSession();
    if (!session) throw redirect({ href: accountLoginUrl(location.href) });
    if (!session.workspace) throw redirect({ href: accountUrl("/welcome") });
    if (!(await signedInRecently()))
      throw redirect({ href: accountReauthUrl(location.href) });
    return { session };
  },
  head: () => ({
    meta: [
      { title: "Connect the phone app · Soroi Calendar" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: MobileConnect,
});

function MobileConnect() {
  const search = Route.useSearch();
  const { session } = Route.useRouteContext();
  return (
    <ConnectPage
      {...search}
      search={search}
      workspace={session.workspace!.name}
      email={session.user.email}
    />
  );
}
