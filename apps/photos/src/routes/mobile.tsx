import { createFileRoute, redirect } from "@tanstack/react-router";
import { signedInRecently } from "~/features/desktop/functions";
import { appRedirect, isChallenge } from "~/features/mobile/challenge";
import { MobileConnectPage } from "~/features/mobile/components/MobileConnectPage";
import { phoneWorkspaces } from "~/features/mobile/functions";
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
    const { currentId, workspaces } = await phoneWorkspaces();
    if (!workspaces.length) throw redirect({ href: accountUrl("/welcome") });
    if (!(await signedInRecently()))
      throw redirect({ href: accountReauthUrl(location.href) });
    return { session, currentId, workspaces };
  },
  head: () => ({
    meta: [
      { title: "Connect the phone app · Soroi Photos" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: MobileConnectPage,
});
