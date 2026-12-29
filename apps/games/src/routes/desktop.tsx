import { createFileRoute, redirect } from "@tanstack/react-router";
import { DesktopConnectPage } from "~/features/desktop/components/DesktopConnectPage";
import { getSession } from "~/features/session/functions";
import { accountLoginUrl } from "~/platform/account-links";

type Search = { port: number; state: string };

export const Route = createFileRoute("/desktop")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const port = Number(search.port);
    const state = typeof search.state === "string" ? search.state : "";
    return {
      port: Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : 0,
      state: /^[\w-]{16,64}$/.test(state) ? state : "",
    };
  },
  beforeLoad: async ({ location }) => {
    const session = await getSession();
    if (!session) throw redirect({ href: accountLoginUrl(location.href) });
    return { session };
  },
  head: () => ({
    meta: [
      { title: "Sign in to the game · Soroi Games" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: DesktopConnectPage,
});
