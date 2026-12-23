import { createFileRoute, redirect } from "@tanstack/react-router";
import { isChallenge } from "~/features/connect/challenge";
import { ConnectPage } from "~/features/connect/components/ConnectPage";
import { isPhoneRedirect } from "~/features/connect/phone-redirect";
import { getSession } from "~/features/session/functions";
import { accountLoginUrl, accountUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

type Search = { challenge: string; state: string; redirect: string };

export const Route = createFileRoute("/mobile")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const text = (value: unknown) => (typeof value === "string" ? value : "");
    const challenge = text(search.challenge);
    const state = text(search.state);
    const back = text(search.redirect);
    return {
      challenge: isChallenge(challenge) ? challenge : "",
      state: /^[\w-]{16,64}$/.test(state) ? state : "",
      // Any other redirect falls back to the app's own scheme.
      redirect: isPhoneRedirect(back, SOROI_DOMAIN)
        ? back
        : "soroisecrets://connect",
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
      { title: "Connect the phone app · Soroi Secrets" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { challenge, state, redirect: back } = Route.useSearch();
  const { session } = Route.useRouteContext();
  return (
    <ConnectPage
      target={
        challenge && state
          ? { kind: "phone", challenge, state, redirect: back }
          : null
      }
      workspace={session.workspace!.name}
      email={session.user.email}
    />
  );
}
