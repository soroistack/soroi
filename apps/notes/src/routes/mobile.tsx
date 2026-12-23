import { createFileRoute, redirect } from "@tanstack/react-router";
import { isChallenge } from "~/features/mobile/challenge";
import { MobileConnectPage } from "~/features/mobile/components/MobileConnectPage";
import { getSession } from "~/features/session/functions";
import { accountLoginUrl, accountUrl } from "~/platform/account-links";

type Search = { challenge: string; state: string };

export const Route = createFileRoute("/mobile")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const challenge =
      typeof search.challenge === "string" ? search.challenge : "";
    const state = typeof search.state === "string" ? search.state : "";
    return {
      challenge: isChallenge(challenge) ? challenge : "",
      state: /^[\w-]{16,64}$/.test(state) ? state : "",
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
      { title: "Connect the phone app · Soroi Notes" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: MobileConnectPage,
});
